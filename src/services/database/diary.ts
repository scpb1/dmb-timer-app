import type { SQLiteDatabase } from 'expo-sqlite';
import { formatISO } from 'date-fns';
import * as Crypto from 'expo-crypto';

import type { DiaryEntry, DiaryKind, DiaryListItem, LetterTheme } from '@/types/diary';
import {
  CUSTOM_LETTER_THEME_ID_PREFIX,
  LETTER_THEME_TITLE_MAX_LENGTH,
} from '@/types/diary';
import type { TrackerMood } from '@/types/trackers';
import { LETTER_THEMES_SEED_VERSION, SEED_LETTER_THEMES } from '@/data/letterThemes';
import {
  diaryListPreview,
  isDiaryDateStamp,
  isDocumentBlank,
  serializeDiaryDocument,
  tryParseDiaryDocument,
} from '@/utils/diaryContent';
import {
  DIARY_PERSONAL_DATE_INDEX,
  diaryEntriesNeedRebuild,
  parseDiaryMoodsJson,
  parseDiaryTagsJson,
  serializeDiaryMoods,
  serializeDiaryTags,
} from '@/utils/diaryMeta';
import { logger } from '@/utils/logger';
import { enqueueDatabaseOp, withSqliteBusyRetry } from './queue';

let diaryDatabase: SQLiteDatabase | null = null;
let previewBackfillGeneration = 0;
let previewBackfillPromise: Promise<void> | null = null;
const previewListeners = new Set<(updates: ReadonlyMap<string, string>) => void>();

export function bindDiaryDatabase(database: SQLiteDatabase | null): void {
  diaryDatabase = database;
  previewBackfillGeneration += 1;
  previewBackfillPromise = null;
}

const CREATE_LETTER_THEMES_TABLE = `
  CREATE TABLE IF NOT EXISTS letter_themes (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  );
`;

const CREATE_DIARY_ENTRIES_TABLE = `
  CREATE TABLE IF NOT EXISTS diary_entries (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('personal', 'letter')),
    entry_date TEXT NOT NULL,
    theme_id TEXT,
    content_json TEXT NOT NULL,
    has_content INTEGER NOT NULL DEFAULT 0,
    tags_json TEXT NOT NULL DEFAULT '[]',
    moods_json TEXT NOT NULL DEFAULT '[]',
    sealed INTEGER NOT NULL DEFAULT 0,
    preview_text TEXT NOT NULL DEFAULT '',
    preview_ready INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );
`;

const CREATE_PERSONAL_DATE_INDEX = `
  CREATE UNIQUE INDEX IF NOT EXISTS ${DIARY_PERSONAL_DATE_INDEX}
  ON diary_entries(kind, entry_date)
  WHERE kind = 'personal'
`;

function getDiaryDatabase(): SQLiteDatabase {
  if (!diaryDatabase) {
    throw new Error('База данных дневника не инициализирована.');
  }

  return diaryDatabase;
}

function runDiaryOp<T>(work: () => Promise<T>, failureMessage: string): Promise<T> {
  return enqueueDatabaseOp(() => withSqliteBusyRetry(work)).catch((error: unknown) => {
    logger.error(failureMessage, error);
    throw error;
  });
}

const DIARY_HAS_CONTENT_BACKFILL = 'diary_has_content_backfill';

async function ensureDiaryHasContent(database: SQLiteDatabase): Promise<void> {
  const marker = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM config WHERE key = ?',
    [DIARY_HAS_CONTENT_BACKFILL],
  );
  if (marker?.value === '1') {
    return;
  }

  const batchSize = 40;
  let offset = 0;
  while (true) {
    const batch = await database.getAllAsync<{ id: string; content_json: string }>(
      'SELECT id, content_json FROM diary_entries ORDER BY id LIMIT ? OFFSET ?',
      [batchSize, offset],
    );
    if (batch.length === 0) {
      break;
    }
    for (const row of batch) {
      const parsed = tryParseDiaryDocument(row.content_json);
      const hasContent = parsed && !isDocumentBlank(parsed) ? 1 : 0;
      await database.runAsync('UPDATE diary_entries SET has_content = ? WHERE id = ?', [
        hasContent,
        row.id,
      ]);
    }
    offset += batch.length;
  }
  await database.runAsync('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)', [
    DIARY_HAS_CONTENT_BACKFILL,
    '1',
  ]);
}

async function ensureDiaryEntryGuards(database: SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TRIGGER IF NOT EXISTS diary_entries_kind_insert
    BEFORE INSERT ON diary_entries
    WHEN NEW.kind NOT IN ('personal', 'letter')
    BEGIN
      SELECT RAISE(ABORT, 'invalid diary kind');
    END;
  `);
  await database.execAsync(`
    CREATE TRIGGER IF NOT EXISTS diary_entries_kind_update
    BEFORE UPDATE ON diary_entries
    WHEN NEW.kind NOT IN ('personal', 'letter')
    BEGIN
      SELECT RAISE(ABORT, 'invalid diary kind');
    END;
  `);
  await database.execAsync(`
    CREATE TRIGGER IF NOT EXISTS diary_entries_date_insert
    BEFORE INSERT ON diary_entries
    WHEN NEW.entry_date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    BEGIN
      SELECT RAISE(ABORT, 'invalid diary date');
    END;
  `);
  await database.execAsync(`
    CREATE TRIGGER IF NOT EXISTS diary_entries_date_update
    BEFORE UPDATE ON diary_entries
    WHEN NEW.entry_date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    BEGIN
      SELECT RAISE(ABORT, 'invalid diary date');
    END;
  `);
}

async function readDiaryIndexMeta(database: SQLiteDatabase): Promise<
  { name: string; unique: boolean; partial: boolean; origin: string }[]
> {
  const indexes = await database.getAllAsync<{ name: string; unique: number; origin: string; partial: number }>(
    `PRAGMA index_list('diary_entries')`,
  );
  return indexes.map((index) => ({
    name: index.name,
    unique: index.unique === 1,
    partial: index.partial === 1,
    origin: index.origin,
  }));
}

async function rebuildDiaryEntriesTable(database: SQLiteDatabase): Promise<void> {
  await database.execAsync('DROP TABLE IF EXISTS diary_entries_new');
  await database.execAsync(`
    CREATE TABLE diary_entries_new (
      id TEXT PRIMARY KEY NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('personal', 'letter')),
      entry_date TEXT NOT NULL,
      theme_id TEXT,
      content_json TEXT NOT NULL,
      has_content INTEGER NOT NULL DEFAULT 0,
      tags_json TEXT NOT NULL DEFAULT '[]',
      moods_json TEXT NOT NULL DEFAULT '[]',
      sealed INTEGER NOT NULL DEFAULT 0,
      preview_text TEXT NOT NULL DEFAULT '',
      preview_ready INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  const columns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(diary_entries)');
  const names = new Set(columns.map((column) => column.name));
  const tagsExpr = names.has('tags_json') ? 'tags_json' : `'[]'`;
  const moodsExpr = names.has('moods_json') ? 'moods_json' : `'[]'`;
  const sealedExpr = names.has('sealed') ? 'sealed' : '0';
  const hasContentExpr = names.has('has_content') ? 'has_content' : '0';
  const previewExpr = names.has('preview_text') ? 'preview_text' : `''`;
  const previewReadyExpr = names.has('preview_ready') ? 'preview_ready' : '0';

  await database.execAsync(`
    INSERT INTO diary_entries_new
      (id, kind, entry_date, theme_id, content_json, has_content, tags_json, moods_json, sealed, preview_text, preview_ready, updated_at)
    SELECT
      id, kind, entry_date, theme_id, content_json, ${hasContentExpr},
      ${tagsExpr}, ${moodsExpr}, ${sealedExpr}, ${previewExpr}, ${previewReadyExpr}, updated_at
    FROM diary_entries
  `);

  await database.execAsync('DROP TABLE diary_entries');
  await database.execAsync('ALTER TABLE diary_entries_new RENAME TO diary_entries');
}

async function ensureDiaryEntriesShape(database: SQLiteDatabase): Promise<void> {
  const table = await database.getFirstAsync<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'diary_entries'`,
  );
  if (!table) {
    await database.execAsync(CREATE_DIARY_ENTRIES_TABLE);
    await database.execAsync(CREATE_PERSONAL_DATE_INDEX);
    return;
  }

  const columns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(diary_entries)');
  const indexes = await readDiaryIndexMeta(database);
  if (
    diaryEntriesNeedRebuild({
      columns: columns.map((column) => column.name),
      indexes,
    })
  ) {
    await rebuildDiaryEntriesTable(database);
  }

  await database.execAsync(CREATE_PERSONAL_DATE_INDEX);
}

async function ensureDiaryPreviewColumns(database: SQLiteDatabase): Promise<void> {
  const columns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(diary_entries)');
  const names = new Set(columns.map((column) => column.name));
  if (!names.has('preview_text')) {
    await database.execAsync(`ALTER TABLE diary_entries ADD COLUMN preview_text TEXT NOT NULL DEFAULT ''`);
  }
  if (!names.has('preview_ready')) {
    await database.execAsync(
      `ALTER TABLE diary_entries ADD COLUMN preview_ready INTEGER NOT NULL DEFAULT 0`,
    );
  }
}

export async function initDiarySchema(database: SQLiteDatabase): Promise<void> {
  bindDiaryDatabase(database);
  await database.execAsync(CREATE_LETTER_THEMES_TABLE);
  await ensureDiaryEntriesShape(database);
  await ensureDiaryPreviewColumns(database);
  await ensureDiaryEntryGuards(database);
  await ensureDiaryHasContent(database);
  await seedLetterThemes(database);
}

async function seedLetterThemes(database: SQLiteDatabase): Promise<void> {
  const versionRow = await database.getFirstAsync<{ value: string }>(
    'SELECT value FROM config WHERE key = ?',
    ['letter_themes_seed_version'],
  );
  const countRow = await database.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM letter_themes WHERE id NOT LIKE ?`,
    [`${CUSTOM_LETTER_THEME_ID_PREFIX}%`],
  );
  const alreadySeeded =
    versionRow?.value === String(LETTER_THEMES_SEED_VERSION) &&
    (countRow?.count ?? 0) === SEED_LETTER_THEMES.length;
  if (alreadySeeded) {
    return;
  }

  await database.withTransactionAsync(async () => {
    await database.runAsync('DELETE FROM letter_themes WHERE id NOT LIKE ?', [
      `${CUSTOM_LETTER_THEME_ID_PREFIX}%`,
    ]);
    const batchSize = 80;
    for (let offset = 0; offset < SEED_LETTER_THEMES.length; offset += batchSize) {
      const batch = SEED_LETTER_THEMES.slice(offset, offset + batchSize);
      const placeholders = batch.map(() => '(?, ?, ?)').join(', ');
      const params = batch.flatMap((theme) => [theme.id, theme.title, theme.sortOrder]);
      await database.runAsync(
        `INSERT INTO letter_themes (id, title, sort_order) VALUES ${placeholders}`,
        params,
      );
    }
    await database.runAsync('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)', [
      'letter_themes_seed_version',
      String(LETTER_THEMES_SEED_VERSION),
    ]);
  });
}

export async function deleteAllDiaryEntries(): Promise<void> {
  const db = getDiaryDatabase();
  await db.runAsync('DELETE FROM diary_entries');
}

interface DiaryEntryRow {
  id: string;
  kind: DiaryKind;
  entry_date: string;
  theme_id: string | null;
  content_json: string;
  tags_json: string | null;
  moods_json: string | null;
  sealed: number | null;
  updated_at: string;
}

function isDiaryKind(value: string): value is DiaryKind {
  return value === 'personal' || value === 'letter';
}

function mapEntry(row: DiaryEntryRow): DiaryEntry {
  if (!isDiaryKind(row.kind) || !isDiaryDateStamp(row.entry_date)) {
    throw new Error('Повреждённая запись дневника');
  }

  const document = tryParseDiaryDocument(row.content_json);
  if (!document) {
    throw new Error('Повреждённая запись дневника');
  }

  return {
    id: row.id,
    kind: row.kind,
    entryDate: row.entry_date,
    themeId: row.theme_id ?? undefined,
    document,
    tags: parseDiaryTagsJson(row.tags_json),
    moods: parseDiaryMoodsJson(row.moods_json),
    sealed: row.sealed === 1,
    updatedAt: row.updated_at,
  };
}

function mapEntrySafe(row: DiaryEntryRow): DiaryEntry | null {
  try {
    return mapEntry(row);
  } catch (error) {
    logger.error('Пропущена повреждённая запись дневника', error);
    return null;
  }
}

const DIARY_ENTRY_COLUMNS = `id, kind, entry_date, theme_id, content_json, tags_json, moods_json, sealed, updated_at`;

async function readLetterThemes(): Promise<LetterTheme[]> {
  const db = getDiaryDatabase();
  const rows = await db.getAllAsync<{ id: string; title: string; sort_order: number }>(
    'SELECT id, title, sort_order FROM letter_themes ORDER BY sort_order ASC',
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    sortOrder: row.sort_order,
  }));
}

export function getLetterThemes(): Promise<LetterTheme[]> {
  return runDiaryOp(readLetterThemes, 'Ошибка чтения тем писем');
}

async function readLetterThemeById(themeId: string): Promise<LetterTheme | null> {
  const db = getDiaryDatabase();
  const row = await db.getFirstAsync<{ id: string; title: string; sort_order: number }>(
    'SELECT id, title, sort_order FROM letter_themes WHERE id = ?',
    [themeId],
  );
  return row ? { id: row.id, title: row.title, sortOrder: row.sort_order } : null;
}

export function getLetterThemeById(themeId: string): Promise<LetterTheme | null> {
  return runDiaryOp(() => readLetterThemeById(themeId), 'Ошибка чтения темы письма');
}

async function insertCustomLetterThemeRow(normalized: string): Promise<LetterTheme> {
  const db = getDiaryDatabase();
  const existing = await db.getAllAsync<{ title: string }>('SELECT title FROM letter_themes');
  const key = normalized.toLocaleLowerCase('ru');
  if (existing.some((row) => row.title.toLocaleLowerCase('ru') === key)) {
    throw new Error('Такая тема уже есть');
  }

  const maxRow = await db.getFirstAsync<{ max_order: number | null }>(
    'SELECT MAX(sort_order) as max_order FROM letter_themes',
  );
  const theme: LetterTheme = {
    id: `${CUSTOM_LETTER_THEME_ID_PREFIX}${Crypto.randomUUID()}`,
    title: normalized,
    sortOrder: (maxRow?.max_order ?? 0) + 1,
  };

  await db.runAsync('INSERT INTO letter_themes (id, title, sort_order) VALUES (?, ?, ?)', [
    theme.id,
    theme.title,
    theme.sortOrder,
  ]);
  return theme;
}

export async function insertCustomLetterTheme(title: string): Promise<LetterTheme> {
  const normalized = title.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    throw new Error('Напиши название темы');
  }
  if (normalized.length > LETTER_THEME_TITLE_MAX_LENGTH) {
    throw new Error(`Не длиннее ${LETTER_THEME_TITLE_MAX_LENGTH} символов`);
  }

  try {
    return await enqueueDatabaseOp(() =>
      withSqliteBusyRetry(() => insertCustomLetterThemeRow(normalized)),
    );
  } catch (error) {
    if (!(error instanceof Error) || error.message !== 'Такая тема уже есть') {
      logger.error('Ошибка добавления своей темы', error);
    }
    throw error;
  }
}

async function readUsedLetterThemeIds(excludeLetterId?: string): Promise<string[]> {
  const db = getDiaryDatabase();
  const rows = excludeLetterId
    ? await db.getAllAsync<{ theme_id: string }>(
        `SELECT DISTINCT theme_id FROM diary_entries
         WHERE kind = 'letter' AND theme_id IS NOT NULL
           AND (has_content = 1 OR sealed = 1) AND id != ?`,
        [excludeLetterId],
      )
    : await db.getAllAsync<{ theme_id: string }>(
        `SELECT DISTINCT theme_id FROM diary_entries
         WHERE kind = 'letter' AND theme_id IS NOT NULL AND (has_content = 1 OR sealed = 1)`,
      );

  return rows.map((row) => row.theme_id).filter(Boolean);
}

export function getUsedLetterThemeIds(excludeLetterId?: string): Promise<string[]> {
  return runDiaryOp(
    () => readUsedLetterThemeIds(excludeLetterId),
    'Ошибка чтения использованных тем',
  );
}

async function readDiaryEntryCounts(): Promise<{ personal: number; letter: number; sealedLetters: number }> {
  const db = getDiaryDatabase();
  const rows = await db.getAllAsync<{ kind: DiaryKind; count: number }>(
    'SELECT kind, COUNT(*) as count FROM diary_entries WHERE has_content = 1 GROUP BY kind',
  );
  const sealedRow = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM diary_entries WHERE kind = 'letter' AND sealed = 1`,
  );

  const result = { personal: 0, letter: 0, sealedLetters: Number(sealedRow?.count) || 0 };
  for (const row of rows) {
    if (row.kind === 'personal' || row.kind === 'letter') {
      result[row.kind] = Number(row.count) || 0;
    }
  }
  return result;
}

export function countDiaryEntriesByKind(): Promise<{
  personal: number;
  letter: number;
  sealedLetters: number;
}> {
  return runDiaryOp(readDiaryEntryCounts, 'Ошибка подсчёта записей дневника');
}

async function readDiaryEntriesByKind(kind: DiaryKind): Promise<DiaryEntry[]> {
  const db = getDiaryDatabase();
  const order =
    kind === 'personal'
      ? 'entry_date DESC, updated_at DESC'
      : 'sealed ASC, updated_at DESC';
  const rows = await db.getAllAsync<DiaryEntryRow>(
    `SELECT ${DIARY_ENTRY_COLUMNS}
     FROM diary_entries
     WHERE kind = ?
     ORDER BY ${order}`,
    [kind],
  );

  return rows.map(mapEntrySafe).filter((entry): entry is DiaryEntry => entry !== null);
}

export function getDiaryEntriesByKind(kind: DiaryKind): Promise<DiaryEntry[]> {
  return runDiaryOp(() => readDiaryEntriesByKind(kind), 'Ошибка чтения записей дневника');
}

const DIARY_LIST_COLUMNS = `id, kind, entry_date, theme_id, preview_text, preview_ready, tags_json, moods_json, sealed, updated_at`;

interface DiaryListRow {
  id: string;
  kind: string;
  entry_date: string;
  theme_id: string | null;
  preview_text: string | null;
  preview_ready: number | null;
  tags_json: string | null;
  moods_json: string | null;
  sealed: number | null;
  updated_at: string;
}

function mapListItem(row: DiaryListRow): DiaryListItem | null {
  if (!isDiaryKind(row.kind) || !isDiaryDateStamp(row.entry_date)) {
    logger.error('Пропущена повреждённая запись дневника', new Error(row.id));
    return null;
  }

  return {
    id: row.id,
    kind: row.kind,
    entryDate: row.entry_date,
    themeId: row.theme_id ?? undefined,
    preview: row.preview_text ?? '',
    previewReady: row.preview_ready === 1,
    tags: parseDiaryTagsJson(row.tags_json),
    moods: parseDiaryMoodsJson(row.moods_json),
    sealed: row.sealed === 1,
    updatedAt: row.updated_at,
  };
}

async function readDiaryListByKind(kind: DiaryKind): Promise<DiaryListItem[]> {
  const db = getDiaryDatabase();
  const order =
    kind === 'personal' ? 'entry_date DESC, updated_at DESC' : 'sealed ASC, updated_at DESC';
  const rows = await db.getAllAsync<DiaryListRow>(
    `SELECT ${DIARY_LIST_COLUMNS}
     FROM diary_entries
     WHERE kind = ? AND (has_content = 1 OR sealed = 1)
     ORDER BY ${order}`,
    [kind],
  );

  return rows.map(mapListItem).filter((entry): entry is DiaryListItem => entry !== null);
}

/** Лента без content_json: полный текст читается только у открытой записи. */
export function getDiaryListByKind(kind: DiaryKind): Promise<DiaryListItem[]> {
  return runDiaryOp(() => readDiaryListByKind(kind), 'Ошибка чтения ленты дневника');
}

async function readLetterThemeTitlesByIds(ids: readonly string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const titles: Record<string, string> = {};
  if (unique.length === 0) {
    return titles;
  }

  const db = getDiaryDatabase();
  const batchSize = 200;
  for (let offset = 0; offset < unique.length; offset += batchSize) {
    const batch = unique.slice(offset, offset + batchSize);
    const placeholders = batch.map(() => '?').join(', ');
    const rows = await db.getAllAsync<{ id: string; title: string }>(
      `SELECT id, title FROM letter_themes WHERE id IN (${placeholders})`,
      batch,
    );
    for (const row of rows) {
      titles[row.id] = row.title;
    }
  }
  return titles;
}

export function getLetterThemeTitlesByIds(ids: readonly string[]): Promise<Record<string, string>> {
  return runDiaryOp(() => readLetterThemeTitlesByIds(ids), 'Ошибка чтения названий тем');
}

const PREVIEW_BACKFILL_BATCH = 6;

function waitForUiTurn(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function publishPreviewUpdates(updates: ReadonlyMap<string, string>): void {
  for (const listener of previewListeners) {
    try {
      listener(updates);
    } catch (error) {
      logger.error('Ошибка обновления превью дневника', error);
    }
  }
}

export function subscribeDiaryPreviewUpdates(
  listener: (updates: ReadonlyMap<string, string>) => void,
): () => void {
  previewListeners.add(listener);
  return () => {
    previewListeners.delete(listener);
  };
}

async function runDiaryPreviewBackfill(generation: number): Promise<void> {
  await runDiaryOp(async () => {
    const db = getDiaryDatabase();
    await db.runAsync(
      `UPDATE diary_entries SET preview_ready = 1 WHERE preview_ready = 0 AND kind != 'personal'`,
    );
    await db.runAsync(
      `UPDATE diary_entries SET preview_ready = 1
       WHERE preview_ready = 0 AND kind = 'personal' AND has_content = 0`,
    );
  }, 'Ошибка подготовки превью дневника');

  while (generation === previewBackfillGeneration) {
    const batch = await runDiaryOp(async () => {
      const db = getDiaryDatabase();
      return db.getAllAsync<{ id: string; content_json: string }>(
        `SELECT id, content_json FROM diary_entries
         WHERE kind = 'personal' AND preview_ready = 0 AND has_content = 1
         LIMIT ?`,
        [PREVIEW_BACKFILL_BATCH],
      );
    }, 'Ошибка подготовки превью дневника');

    if (generation !== previewBackfillGeneration || batch.length === 0) {
      return;
    }

    const updates = new Map<string, string>();
    for (const row of batch) {
      if (generation !== previewBackfillGeneration) {
        return;
      }
      const document = tryParseDiaryDocument(row.content_json);
      updates.set(row.id, document ? diaryListPreview(document) : '');
      await waitForUiTurn();
    }

    if (generation !== previewBackfillGeneration) {
      return;
    }

    await runDiaryOp(async () => {
      const db = getDiaryDatabase();
      await db.withTransactionAsync(async () => {
        for (const [id, preview] of updates) {
          await db.runAsync(
            `UPDATE diary_entries SET preview_text = ?, preview_ready = 1 WHERE id = ? AND preview_ready = 0`,
            [preview, id],
          );
        }
      });
    }, 'Ошибка подготовки превью дневника');

    if (generation !== previewBackfillGeneration) {
      return;
    }
    publishPreviewUpdates(updates);
    await waitForUiTurn();
  }
}

/** Старые личные записи дописывают короткое превью пачками, между ними экран отвечает. */
export function ensureDiaryPreviewBackfill(): void {
  if (previewBackfillPromise) {
    return;
  }
  const generation = previewBackfillGeneration;
  previewBackfillPromise = runDiaryPreviewBackfill(generation).catch((error: unknown) => {
    logger.error('Ошибка подготовки превью дневника', error);
    if (generation === previewBackfillGeneration) {
      previewBackfillPromise = null;
    }
  });
}

async function readDiaryCalendarMarks(): Promise<{
  personal: string[];
  letter: string[];
  personalMoods: Record<string, TrackerMood>;
}> {
  const db = getDiaryDatabase();
  const rows = await db.getAllAsync<{ entry_date: string; kind: DiaryKind; moods_json: string | null }>(
    `SELECT entry_date, kind, moods_json
     FROM diary_entries
     WHERE has_content = 1 AND kind IN ('personal', 'letter')
     ORDER BY entry_date ASC`,
  );

  const personal: string[] = [];
  const letter: string[] = [];
  const personalMoods: Record<string, TrackerMood> = {};
  for (const row of rows) {
    if (row.kind === 'personal') {
      personal.push(row.entry_date);
      const moods = parseDiaryMoodsJson(row.moods_json);
      if (moods[0]) {
        personalMoods[row.entry_date] = moods[0];
      }
    } else if (row.kind === 'letter') {
      letter.push(row.entry_date);
    }
  }

  return { personal, letter, personalMoods };
}

/** Даты непустых записей для календаря дневника */
export function getDiaryCalendarMarks(): Promise<{
  personal: string[];
  letter: string[];
  personalMoods: Record<string, TrackerMood>;
}> {
  return runDiaryOp(readDiaryCalendarMarks, 'Ошибка чтения отметок календаря дневника');
}

async function readDiaryEntry(kind: DiaryKind, entryDate: string): Promise<DiaryEntry | null> {
  if (!isDiaryKind(kind) || !isDiaryDateStamp(entryDate)) {
    throw new Error('Некорректная дата или тип записи дневника');
  }

  const db = getDiaryDatabase();
  const row = await db.getFirstAsync<DiaryEntryRow>(
    `SELECT ${DIARY_ENTRY_COLUMNS}
     FROM diary_entries
     WHERE kind = ? AND entry_date = ?`,
    [kind, entryDate],
  );

  return row ? mapEntry(row) : null;
}

export function getDiaryEntry(kind: DiaryKind, entryDate: string): Promise<DiaryEntry | null> {
  return runDiaryOp(() => readDiaryEntry(kind, entryDate), 'Ошибка чтения записи дневника');
}

async function readDiaryEntryById(id: string): Promise<DiaryEntry | null> {
  if (!id) {
    throw new Error('Некорректная запись дневника');
  }

  const db = getDiaryDatabase();
  const row = await db.getFirstAsync<DiaryEntryRow>(
    `SELECT ${DIARY_ENTRY_COLUMNS}
     FROM diary_entries
     WHERE id = ?`,
    [id],
  );

  return row ? mapEntry(row) : null;
}

export function getDiaryEntryById(id: string): Promise<DiaryEntry | null> {
  return runDiaryOp(() => readDiaryEntryById(id), 'Ошибка чтения записи дневника');
}

export interface UpsertDiaryEntryInput {
  id?: string;
  kind: DiaryKind;
  entryDate: string;
  themeId?: string;
  document: DiaryEntry['document'];
  tags?: string[];
  moods?: TrackerMood[];
}

async function writeDiaryEntry(input: UpsertDiaryEntryInput): Promise<DiaryEntry> {
  if (!isDiaryKind(input.kind) || !isDiaryDateStamp(input.entryDate)) {
    throw new Error('Некорректная дата или тип записи дневника');
  }

  const db = getDiaryDatabase();
  const existing = input.id
    ? await readDiaryEntryById(input.id)
    : input.kind === 'personal'
      ? await readDiaryEntry('personal', input.entryDate)
      : null;

  if (existing?.sealed) {
    throw new Error('Письмо запечатано');
  }

  const id = existing?.id ?? input.id ?? Crypto.randomUUID();
  const updatedAt = formatISO(new Date());
  const contentJson = serializeDiaryDocument(input.document);
  const hasContent = isDocumentBlank(input.document) ? 0 : 1;
  const preview = diaryListPreview(input.document);
  const tags = input.tags ?? existing?.tags ?? [];
  const moods = input.moods ?? existing?.moods ?? [];
  const tagsJson = serializeDiaryTags(tags);
  const moodsJson = serializeDiaryMoods(moods);
  const themeId = input.themeId ?? existing?.themeId;

  await db.runAsync(
    `INSERT OR REPLACE INTO diary_entries
      (id, kind, entry_date, theme_id, content_json, has_content, tags_json, moods_json, sealed, preview_text, preview_ready, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?)`,
    [
      id,
      input.kind,
      input.entryDate,
      themeId ?? null,
      contentJson,
      hasContent,
      tagsJson,
      moodsJson,
      preview,
      updatedAt,
    ],
  );

  return {
    id,
    kind: input.kind,
    entryDate: input.entryDate,
    themeId,
    document: input.document,
    tags: parseDiaryTagsJson(tagsJson),
    moods: parseDiaryMoodsJson(moodsJson),
    sealed: false,
    updatedAt,
  };
}

export function upsertDiaryEntry(input: UpsertDiaryEntryInput): Promise<DiaryEntry> {
  return runDiaryOp(() => writeDiaryEntry(input), 'Ошибка сохранения записи дневника');
}

async function writeSealDiaryLetter(id: string): Promise<DiaryEntry> {
  const existing = await readDiaryEntryById(id);
  if (!existing || existing.kind !== 'letter') {
    throw new Error('Письмо не найдено');
  }
  if (isDocumentBlank(existing.document)) {
    throw new Error('Пустое письмо нельзя запечатать');
  }
  if (existing.sealed) {
    return existing;
  }

  const db = getDiaryDatabase();
  const updatedAt = formatISO(new Date());
  await db.runAsync('UPDATE diary_entries SET sealed = 1, has_content = 1, updated_at = ? WHERE id = ?', [
    updatedAt,
    id,
  ]);

  return { ...existing, sealed: true, updatedAt };
}

export function sealDiaryLetter(id: string): Promise<DiaryEntry> {
  return runDiaryOp(() => writeSealDiaryLetter(id), 'Ошибка запечатывания письма');
}
