import {
  type AutoSchedule,
  autoScheduleEnabled,
  isAutoScheduleKind,
  normalizeAutoSchedule,
  normalizeClockMinute,
  scheduleFromLegacyMode,
} from './chatSchedule';
import { config } from './config';
import { query, withTransaction, type DbClient } from './db';
import { emptyEvents, KNOWN_EVENTS, normalizeEvents, type EventsStorage } from './events';
import { fromIsoDay } from './progress';
import { DIGEST_HOUR, MOSCOW_TIME_ZONE, normalizeTimeZone } from './time';

export type { AutoSchedule };

export interface UserRecord {
  telegramId: number;
  username: string | null;
  firstName: string;
  userName: string;
  partnerName: string;
  enlistmentDate: string | null;
  demobilizationDate: string | null;
  timeZone: string;
  events: EventsStorage;
  createdAt: string;
  updatedAt: string;
}

export type FeedbackKind = 'liked' | 'annoys' | 'bug' | 'idea';

export interface PendingFeedback {
  id: string;
  fromId: number;
  fromName: string;
  fromUsername: string | null;
  kind: FeedbackKind | string;
  text: string;
  createdAt: string;
}

export type DigestMode = 'daily' | 'weekly' | 'monthly' | 'custom' | 'never';

/** Как считать «N ддд» в сводке дембелей */
export type DigestDaysMode = 'calendar' | 'timer';

export function isDigestDaysMode(value: string): value is DigestDaysMode {
  return value === 'calendar' || value === 'timer';
}

export function isDigestMode(value: string): value is DigestMode {
  return value === 'daily' || value === 'weekly' || value === 'monthly' || value === 'custom' || value === 'never';
}

export function isFeedbackKind(value: string): value is FeedbackKind {
  return value === 'liked' || value === 'annoys' || value === 'bug' || value === 'idea';
}

export interface ChatRecord {
  chatId: number;
  title: string;
  /** Бот сейчас состоит в этой беседе. */
  botPresent: boolean;
  /** Когда бота добавили в беседу. Пусто, если увидели только выход. */
  addedAt: string | null;
  /** Когда бота удалили. Пусто, пока он в беседе. */
  removedAt: string | null;
  mode: DigestMode;
  customDays: number;
  digestHour: number;
  digestMinute: number;
  digestSchedule: AutoSchedule;
  eventsHour: number;
  eventsMinute: number;
  eventsSchedule: AutoSchedule;
  digestDaysMode: DigestDaysMode;
  /** Единый пояс беседы для дня и таймера в чате. */
  timeZone: string;
  memberIds: number[];
  lastDigestOn: string | null;
  lastHolidayOn: string | null;
  lastMilestoneOn: string | null;
  lastTomorrowOn: string | null;
  createdAt: string;
  updatedAt: string;
}

export const JSON_IMPORT_FLAG = 'json_store_imported_at';

interface UserRow {
  telegram_id: number;
  username: string | null;
  first_name: string;
  user_name: string;
  partner_name: string;
  enlistment_date: string | null;
  demobilization_date: string | null;
  time_zone: string | null;
  events: unknown;
  created_at: Date | string;
  updated_at: Date | string;
}

interface ChatRow {
  chat_id: number;
  title: string;
  bot_present: boolean;
  added_at: Date | string | null;
  removed_at: Date | string | null;
  mode: string;
  custom_days: number;
  digest_hour: number;
  digest_minute: number;
  digest_schedule_kind: string;
  digest_interval_days: number;
  digest_weekday: number;
  digest_month_day: number;
  events_hour: number;
  events_minute: number;
  events_schedule_kind: string;
  events_interval_days: number;
  events_weekday: number;
  events_month_day: number;
  digest_days_mode: string;
  time_zone: string | null;
  last_digest_on: string | null;
  last_holiday_on: string | null;
  last_milestone_on: string | null;
  last_tomorrow_on: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  member_ids: Array<number | string> | null;
}

interface FeedbackRow {
  id: string;
  from_id: number;
  from_name: string;
  from_username: string | null;
  kind: string;
  body: string;
  created_at: Date | string;
}

export type ImportResult =
  | { status: 'already'; at: string }
  | { status: 'imported'; users: number; chats: number; feedback: number };

function nowIso(): string {
  return new Date().toISOString();
}

function toIso(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value).toISOString();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function asFiniteNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(number) ? number : null;
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** Username Telegram уже приходит без @. На всякий случай снимаем @ и пустую строку. */
export function storedUsername(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const clean = value.replace(/^@+/, '').trim();
  return clean || null;
}

function normalizeDigestHour(value: unknown): number {
  const hour = typeof value === 'number' ? Math.trunc(value) : DIGEST_HOUR;
  if (!Number.isFinite(hour)) {
    return DIGEST_HOUR;
  }
  return Math.min(23, Math.max(0, hour));
}

function normalizeMode(value: unknown): DigestMode {
  return typeof value === 'string' && isDigestMode(value) ? value : 'daily';
}

function normalizeDigestDaysMode(value: unknown): DigestDaysMode {
  return typeof value === 'string' && isDigestDaysMode(value) ? value : 'calendar';
}

function readScheduleRow(
  kind: string | undefined,
  intervalDays: number | undefined,
  weekday: number | undefined,
  monthDay: number | undefined,
  fallback: AutoSchedule,
): AutoSchedule {
  if (kind && isAutoScheduleKind(kind)) {
    return normalizeAutoSchedule({
      kind,
      intervalDays: intervalDays ?? fallback.intervalDays,
      weekday: weekday ?? fallback.weekday,
      monthDay: monthDay ?? fallback.monthDay,
    });
  }
  return fallback;
}

function normalizeCustomDays(value: unknown): number {
  const days = typeof value === 'number' ? Math.trunc(value) : 14;
  if (!Number.isFinite(days)) {
    return 14;
  }
  return Math.min(365, Math.max(1, days));
}

function memberIdsOf(value: Array<number | string> | null): number[] {
  if (!value) {
    return [];
  }
  return value.map((id) => Number(id)).filter((id) => Number.isFinite(id));
}

function mapUser(row: UserRow): UserRecord {
  return {
    telegramId: Number(row.telegram_id),
    username: storedUsername(row.username),
    firstName: typeof row.first_name === 'string' ? row.first_name : '',
    userName: typeof row.user_name === 'string' ? row.user_name : '',
    partnerName: typeof row.partner_name === 'string' ? row.partner_name : '',
    enlistmentDate: row.enlistment_date ?? null,
    demobilizationDate: row.demobilization_date ?? null,
    timeZone: normalizeTimeZone(row.time_zone),
    events: normalizeEvents(row.events),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function normalizeChat(chat: ChatRecord): ChatRecord {
  const digestHour = normalizeDigestHour(chat.digestHour);
  const customDays = Math.trunc(chat.customDays);
  return {
    ...chat,
    mode: normalizeMode(chat.mode),
    customDays: Number.isFinite(customDays) ? customDays : 14,
    digestHour,
    digestMinute: normalizeClockMinute(chat.digestMinute),
    digestSchedule: normalizeAutoSchedule(chat.digestSchedule),
    eventsHour: normalizeDigestHour(chat.eventsHour ?? digestHour),
    eventsMinute: normalizeClockMinute(chat.eventsMinute),
    eventsSchedule: normalizeAutoSchedule(chat.eventsSchedule),
    digestDaysMode: normalizeDigestDaysMode(chat.digestDaysMode),
    timeZone: normalizeTimeZone(chat.timeZone),
    lastMilestoneOn: chat.lastMilestoneOn ?? null,
    lastTomorrowOn: chat.lastTomorrowOn ?? null,
  };
}

function mapChat(row: ChatRow): ChatRecord {
  const digestHour = normalizeDigestHour(row.digest_hour);
  const legacySchedule = scheduleFromLegacyMode(normalizeMode(row.mode), row.custom_days);
  const digestSchedule = readScheduleRow(
    row.digest_schedule_kind,
    row.digest_interval_days,
    row.digest_weekday,
    row.digest_month_day,
    legacySchedule,
  );
  const eventsSchedule = readScheduleRow(
    row.events_schedule_kind,
    row.events_interval_days,
    row.events_weekday,
    row.events_month_day,
    legacySchedule,
  );
  return normalizeChat({
    chatId: Number(row.chat_id),
    title: row.title ?? '',
    botPresent: row.bot_present !== false,
    addedAt: row.added_at ? toIso(row.added_at) : null,
    removedAt: row.removed_at ? toIso(row.removed_at) : null,
    mode: normalizeMode(row.mode),
    customDays: row.custom_days,
    digestHour,
    digestMinute: row.digest_minute,
    digestSchedule,
    eventsHour: normalizeDigestHour(row.events_hour ?? digestHour),
    eventsMinute: row.events_minute,
    eventsSchedule,
    digestDaysMode: normalizeDigestDaysMode(row.digest_days_mode),
    timeZone: normalizeTimeZone(row.time_zone),
    memberIds: memberIdsOf(row.member_ids),
    lastDigestOn: row.last_digest_on ?? null,
    lastHolidayOn: row.last_holiday_on ?? null,
    lastMilestoneOn: row.last_milestone_on ?? null,
    lastTomorrowOn: row.last_tomorrow_on ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  });
}

function mapFeedback(row: FeedbackRow): PendingFeedback {
  return {
    id: String(row.id),
    fromId: Number(row.from_id),
    fromName: row.from_name,
    fromUsername: row.from_username ?? null,
    kind: row.kind,
    text: row.body,
    createdAt: toIso(row.created_at),
  };
}

const CHAT_SELECT = `
  SELECT
    c.chat_id,
    c.title,
    c.bot_present,
    c.added_at,
    c.removed_at,
    c.mode,
    c.custom_days,
    c.digest_hour,
    c.digest_minute,
    c.digest_schedule_kind,
    c.digest_interval_days,
    c.digest_weekday,
    c.digest_month_day,
    c.events_hour,
    c.events_minute,
    c.events_schedule_kind,
    c.events_interval_days,
    c.events_weekday,
    c.events_month_day,
    c.digest_days_mode,
    c.time_zone,
    c.last_digest_on,
    c.last_holiday_on,
    c.last_milestone_on,
    c.last_tomorrow_on,
    c.created_at,
    c.updated_at,
    COALESCE(
      (
        SELECT array_agg(m.telegram_id ORDER BY m.position)
        FROM chat_members m
        WHERE m.chat_id = c.chat_id
      ),
      ARRAY[]::bigint[]
    ) AS member_ids
  FROM chats c
`;

const userWriteTail = new Map<number, Promise<void>>();

/** Личка и беседа – разные чаты, поэтому очередь апдейтов их не сериализует. */
function withUserWriteLock<T>(telegramId: number, task: () => Promise<T>): Promise<T> {
  const previous = userWriteTail.get(telegramId) ?? Promise.resolve();
  const run = previous.then(task, task);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  userWriteTail.set(telegramId, settled);
  void settled.finally(() => {
    if (userWriteTail.get(telegramId) === settled) {
      userWriteTail.delete(telegramId);
    }
  });
  return run;
}

async function loadUser(client: DbClient, telegramId: number, forUpdate = false): Promise<UserRecord | undefined> {
  const sql = forUpdate
    ? 'SELECT * FROM users WHERE telegram_id = $1 FOR UPDATE'
    : 'SELECT * FROM users WHERE telegram_id = $1';
  const result = await client.query<UserRow>(sql, [telegramId]);
  const row = result.rows[0];
  return row ? mapUser(row) : undefined;
}

function userWriteParams(user: UserRecord): unknown[] {
  return [
    user.telegramId,
    storedUsername(user.username),
    user.firstName.trim() || 'друг',
    user.userName,
    user.partnerName,
    user.enlistmentDate,
    user.demobilizationDate,
    normalizeTimeZone(user.timeZone),
    JSON.stringify(normalizeEvents(user.events)),
    user.createdAt,
    user.updatedAt,
  ];
}

/** Импорт и полная перезапись. В живом боте так писать нельзя: затрёт чужую колонку. */
async function writeUser(client: DbClient, user: UserRecord): Promise<void> {
  await client.query(
    `
    INSERT INTO users (
      telegram_id, username, first_name, user_name, partner_name,
      enlistment_date, demobilization_date, time_zone, events, created_at, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
    ON CONFLICT (telegram_id) DO UPDATE SET
      username = EXCLUDED.username,
      first_name = EXCLUDED.first_name,
      user_name = EXCLUDED.user_name,
      partner_name = EXCLUDED.partner_name,
      enlistment_date = EXCLUDED.enlistment_date,
      demobilization_date = EXCLUDED.demobilization_date,
      time_zone = EXCLUDED.time_zone,
      events = EXCLUDED.events,
      created_at = users.created_at,
      updated_at = EXCLUDED.updated_at
    `,
    userWriteParams(user),
  );
}

/** Имя в Telegram. Даты, события и имена пары не трогает. */
async function writeUserIdentity(
  client: DbClient,
  input: { telegramId: number; username?: string | null; firstName?: string | null },
): Promise<UserRecord> {
  const timestamp = nowIso();
  const result = await client.query<UserRow>(
    `
    INSERT INTO users (
      telegram_id, username, first_name, user_name, partner_name,
      enlistment_date, demobilization_date, time_zone, events, created_at, updated_at
    )
    VALUES (
      $1, $2, COALESCE(NULLIF(btrim($3), ''), 'друг'), '', '',
      NULL, NULL, $4, $5::jsonb, $6, $6
    )
    ON CONFLICT (telegram_id) DO UPDATE SET
      username = CASE WHEN $7::boolean THEN EXCLUDED.username ELSE users.username END,
      first_name = CASE
        WHEN btrim($3) = '' THEN users.first_name
        ELSE EXCLUDED.first_name
      END,
      updated_at = EXCLUDED.updated_at
    RETURNING *
    `,
    [
      input.telegramId,
      storedUsername(input.username),
      input.firstName?.trim() ?? '',
      normalizeTimeZone(undefined),
      JSON.stringify(emptyEvents()),
      timestamp,
      input.username !== undefined,
    ],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error(`Не записала пользователя ${input.telegramId}`);
  }
  return mapUser(row);
}

/** Даты, пояс, имена пары и события. Username и first_name остаются как в базе. */
async function writeUserProfile(client: DbClient, user: UserRecord): Promise<UserRecord> {
  const params = userWriteParams({
    ...user,
    events: normalizeEvents(user.events),
    timeZone: normalizeTimeZone(user.timeZone),
    updatedAt: user.updatedAt || nowIso(),
  });
  const result = await client.query<UserRow>(
    `
    INSERT INTO users (
      telegram_id, username, first_name, user_name, partner_name,
      enlistment_date, demobilization_date, time_zone, events, created_at, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
    ON CONFLICT (telegram_id) DO UPDATE SET
      user_name = EXCLUDED.user_name,
      partner_name = EXCLUDED.partner_name,
      enlistment_date = EXCLUDED.enlistment_date,
      demobilization_date = EXCLUDED.demobilization_date,
      time_zone = EXCLUDED.time_zone,
      events = EXCLUDED.events,
      created_at = users.created_at,
      updated_at = EXCLUDED.updated_at
    RETURNING *
    `,
    params,
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error(`Не записала профиль ${user.telegramId}`);
  }
  return mapUser(row);
}

async function lockChatRow(client: DbClient, chatId: number): Promise<boolean> {
  const result = await client.query('SELECT chat_id FROM chats WHERE chat_id = $1 FOR UPDATE', [chatId]);
  return (result.rowCount ?? 0) > 0;
}

async function loadChat(client: DbClient, chatId: number): Promise<ChatRecord | undefined> {
  const result = await client.query<ChatRow>(`${CHAT_SELECT} WHERE c.chat_id = $1`, [chatId]);
  const row = result.rows[0];
  return row ? mapChat(row) : undefined;
}

function chatWriteParams(chat: ChatRecord): unknown[] {
  return [
    chat.chatId,
    chat.title,
    chat.botPresent,
    chat.addedAt,
    chat.removedAt,
    chat.mode,
    chat.customDays,
    chat.digestHour,
    chat.digestMinute,
    chat.digestSchedule.kind,
    chat.digestSchedule.intervalDays,
    chat.digestSchedule.weekday,
    chat.digestSchedule.monthDay,
    chat.eventsHour,
    chat.eventsMinute,
    chat.eventsSchedule.kind,
    chat.eventsSchedule.intervalDays,
    chat.eventsSchedule.weekday,
    chat.eventsSchedule.monthDay,
    chat.digestDaysMode,
    chat.timeZone,
    chat.lastDigestOn,
    chat.lastHolidayOn,
    chat.lastMilestoneOn,
    chat.lastTomorrowOn,
    chat.createdAt,
    chat.updatedAt,
  ];
}

const CHAT_UPSERT_SQL = `
  INSERT INTO chats (
    chat_id, title, bot_present, added_at, removed_at, mode, custom_days,
    digest_hour, digest_minute, digest_schedule_kind, digest_interval_days, digest_weekday, digest_month_day,
    events_hour, events_minute, events_schedule_kind, events_interval_days, events_weekday, events_month_day,
    digest_days_mode, time_zone, last_digest_on, last_holiday_on, last_milestone_on, last_tomorrow_on,
    created_at, updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
  ON CONFLICT (chat_id) DO UPDATE SET
    title = EXCLUDED.title,
    bot_present = EXCLUDED.bot_present,
    added_at = EXCLUDED.added_at,
    removed_at = EXCLUDED.removed_at,
    mode = EXCLUDED.mode,
    custom_days = EXCLUDED.custom_days,
    digest_hour = EXCLUDED.digest_hour,
    digest_minute = EXCLUDED.digest_minute,
    digest_schedule_kind = EXCLUDED.digest_schedule_kind,
    digest_interval_days = EXCLUDED.digest_interval_days,
    digest_weekday = EXCLUDED.digest_weekday,
    digest_month_day = EXCLUDED.digest_month_day,
    events_hour = EXCLUDED.events_hour,
    events_minute = EXCLUDED.events_minute,
    events_schedule_kind = EXCLUDED.events_schedule_kind,
    events_interval_days = EXCLUDED.events_interval_days,
    events_weekday = EXCLUDED.events_weekday,
    events_month_day = EXCLUDED.events_month_day,
    digest_days_mode = EXCLUDED.digest_days_mode,
    time_zone = EXCLUDED.time_zone,
    last_digest_on = EXCLUDED.last_digest_on,
    last_holiday_on = EXCLUDED.last_holiday_on,
    last_milestone_on = EXCLUDED.last_milestone_on,
    last_tomorrow_on = EXCLUDED.last_tomorrow_on,
    created_at = chats.created_at,
    updated_at = EXCLUDED.updated_at
`;

async function syncChatMembers(client: DbClient, chatId: number, memberIds: number[]): Promise<void> {
  const ids = [...new Set(memberIds)];
  if (ids.length === 0) {
    await client.query('DELETE FROM chat_members WHERE chat_id = $1', [chatId]);
    return;
  }
  await client.query(
    'DELETE FROM chat_members WHERE chat_id = $1 AND NOT (telegram_id = ANY($2::bigint[]))',
    [chatId, ids],
  );
  await client.query(
    `
    INSERT INTO chat_members (chat_id, telegram_id, position)
    SELECT $1, member_id, (ordinality - 1)::int
    FROM unnest($2::bigint[]) WITH ORDINALITY AS listed(member_id, ordinality)
    ON CONFLICT (chat_id, telegram_id) DO UPDATE SET position = EXCLUDED.position
    `,
    [chatId, ids],
  );
}

async function insertChat(client: DbClient, chat: ChatRecord, syncMembers: boolean): Promise<void> {
  await client.query(CHAT_UPSERT_SQL, chatWriteParams(chat));
  if (syncMembers) {
    await syncChatMembers(client, chat.chatId, chat.memberIds);
  }
}

function notePresence(chat: ChatRecord, present: boolean, timestamp: string): boolean {
  if (chat.botPresent === present) {
    return false;
  }
  chat.botPresent = present;
  if (present) {
    chat.addedAt = timestamp;
    chat.removedAt = null;
  } else {
    chat.removedAt = timestamp;
  }
  return true;
}

function earlierIso(a: string | null, b: string | null): string | null {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  return a < b ? a : b;
}

function laterIso(a: string | null, b: string | null): string | null {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  return a > b ? a : b;
}

function blankChat(chatId: number, title: string, timestamp: string, present = true): ChatRecord {
  return {
    chatId,
    title,
    botPresent: present,
    addedAt: present ? timestamp : null,
    removedAt: present ? null : timestamp,
    mode: 'daily',
    customDays: 14,
    digestHour: DIGEST_HOUR,
    digestMinute: 0,
    digestSchedule: scheduleFromLegacyMode('daily', 14),
    eventsHour: DIGEST_HOUR,
    eventsMinute: 0,
    eventsSchedule: scheduleFromLegacyMode('daily', 14),
    digestDaysMode: 'calendar',
    timeZone: MOSCOW_TIME_ZONE,
    memberIds: [],
    lastDigestOn: null,
    lastHolidayOn: null,
    lastMilestoneOn: null,
    lastTomorrowOn: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

async function patchChat(chatId: number, patch: (chat: ChatRecord) => void): Promise<ChatRecord | undefined> {
  return withTransaction(async (client) => {
    if (!(await lockChatRow(client, chatId))) {
      return undefined;
    }
    const chat = await loadChat(client, chatId);
    if (!chat) {
      return undefined;
    }
    const membersBefore = chat.memberIds.join(',');
    patch(chat);
    chat.updatedAt = nowIso();
    await insertChat(client, chat, chat.memberIds.join(',') !== membersBefore);
    return chat;
  });
}

const CHAT_INSERT_SQL = `
  INSERT INTO chats (
    chat_id, title, bot_present, added_at, removed_at, mode, custom_days,
    digest_hour, digest_minute, digest_schedule_kind, digest_interval_days, digest_weekday, digest_month_day,
    events_hour, events_minute, events_schedule_kind, events_interval_days, events_weekday, events_month_day,
    digest_days_mode, time_zone, last_digest_on, last_holiday_on, last_milestone_on, last_tomorrow_on,
    created_at, updated_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
  ON CONFLICT (chat_id) DO NOTHING
`;

async function createChat(client: DbClient, chat: ChatRecord): Promise<boolean> {
  const result = await client.query(`${CHAT_INSERT_SQL} RETURNING chat_id`, chatWriteParams(chat));
  if ((result.rowCount ?? 0) === 0) {
    return false;
  }
  if (chat.memberIds.length > 0) {
    await syncChatMembers(client, chat.chatId, chat.memberIds);
  }
  return true;
}

export async function jsonImportStamp(): Promise<string | null> {
  const result = await query<{ value: string }>('SELECT value FROM app_meta WHERE key = $1', [JSON_IMPORT_FLAG]);
  return result.rows[0]?.value ?? null;
}

export async function getAdminChatId(): Promise<number | null> {
  const result = await query<{ value: string }>('SELECT value FROM app_meta WHERE key = $1', ['admin_chat_id']);
  const stored = result.rows[0] ? Number(result.rows[0].value) : NaN;
  if (Number.isFinite(stored)) {
    return stored;
  }
  return config.adminChatId ?? null;
}

const FEEDBACK_SELECT = `
  SELECT id::text AS id, from_id, from_name, from_username, kind, body, created_at
  FROM pending_feedback
`;

export async function listPendingFeedback(): Promise<PendingFeedback[]> {
  const pending = await query<FeedbackRow>(`${FEEDBACK_SELECT} ORDER BY id`);
  return pending.rows.map(mapFeedback);
}

export async function deletePendingFeedback(id: string): Promise<void> {
  await query('DELETE FROM pending_feedback WHERE id = $1::bigint', [id]);
}

export async function findUsersByUsername(username: string): Promise<UserRecord[]> {
  const needle = username.replace(/^@/, '').trim().toLowerCase();
  if (!needle) {
    return [];
  }
  const result = await query<UserRow>(
    `
    SELECT * FROM users
    WHERE lower(regexp_replace(coalesce(username, ''), '^@', '')) = $1
    ORDER BY updated_at DESC
    LIMIT 3
    `,
    [needle],
  );
  return result.rows.map(mapUser);
}

export async function findUserByUsername(username: string): Promise<UserRecord | undefined> {
  const users = await findUsersByUsername(username);
  return users.length === 1 ? users[0] : undefined;
}

export async function getUser(telegramId: number): Promise<UserRecord | undefined> {
  const result = await query<UserRow>('SELECT * FROM users WHERE telegram_id = $1', [telegramId]);
  const row = result.rows[0];
  return row ? mapUser(row) : undefined;
}

export async function getUsersByIds(telegramIds: number[]): Promise<UserRecord[]> {
  if (telegramIds.length === 0) {
    return [];
  }
  const result = await query<UserRow>('SELECT * FROM users WHERE telegram_id = ANY($1::bigint[])', [telegramIds]);
  const byId = new Map<number, UserRecord>();
  for (const row of result.rows) {
    const user = mapUser(row);
    byId.set(user.telegramId, user);
  }
  const users: UserRecord[] = [];
  for (const id of telegramIds) {
    const user = byId.get(id);
    if (user) {
      users.push(user);
    }
  }
  return users;
}

export async function listChats(): Promise<ChatRecord[]> {
  const result = await query<ChatRow>(`${CHAT_SELECT} ORDER BY c.chat_id`);
  return result.rows.map(mapChat);
}

/** Чаты, которым в этот час ещё есть что отправить. Остальных не таскаем вместе с участниками. */
export async function listChatsDue(hourNow: number, minuteNow = 0): Promise<ChatRecord[]> {
  const result = await query<ChatRow>(
    `
    ${CHAT_SELECT}
    WHERE c.bot_present = true
      AND (
        (
          c.digest_schedule_kind <> 'never'
          AND (
            $1::int > c.digest_hour
            OR ($1::int = c.digest_hour AND $2::int >= c.digest_minute)
          )
        )
        OR (
          c.events_schedule_kind <> 'never'
          AND (
            $1::int > c.events_hour
            OR ($1::int = c.events_hour AND $2::int >= c.events_minute)
          )
        )
      )
    ORDER BY c.chat_id
    `,
    [hourNow, minuteNow],
  );
  return result.rows.map(mapChat);
}

export async function sentNoticeKeys(chatId: number, day: string, kind: string): Promise<Set<string>> {
  const result = await query<{ notice_key: string }>(
    'SELECT notice_key FROM chat_sent_notices WHERE chat_id = $1 AND day = $2 AND kind = $3',
    [chatId, day, kind],
  );
  return new Set(result.rows.map((row) => row.notice_key));
}

export async function rememberSentNotices(
  chatId: number,
  day: string,
  kind: string,
  keys: string[],
): Promise<void> {
  if (keys.length === 0) {
    return;
  }
  await query(
    `
    INSERT INTO chat_sent_notices (chat_id, day, kind, notice_key)
    SELECT $1, $2, $3, notice_key
    FROM unnest($4::text[]) AS listed(notice_key)
    ON CONFLICT DO NOTHING
    `,
    [chatId, day, kind, keys],
  );
}

export async function getChat(chatId: number): Promise<ChatRecord | undefined> {
  const result = await query<ChatRow>(`${CHAT_SELECT} WHERE c.chat_id = $1`, [chatId]);
  const row = result.rows[0];
  return row ? mapChat(row) : undefined;
}

export interface AudiencePerson {
  telegramId: number;
  username: string | null;
  addedAt: string;
}

export interface AudienceGroup {
  chatId: number;
  title: string;
  present: boolean;
  addedAt: string | null;
  removedAt: string | null;
}

export interface AudienceSnapshot {
  users: number;
  withUsername: number;
  withoutUsername: number;
  groupsNow: number;
  groupsLeft: number;
  people: AudiencePerson[];
  groups: AudienceGroup[];
}

export async function stripAtFromUsernames(): Promise<number> {
  const result = await query(
    `
    UPDATE users
    SET username = NULLIF(regexp_replace(btrim(username), '^@+', ''), '')
    WHERE username IS NOT NULL
      AND username IS DISTINCT FROM NULLIF(regexp_replace(btrim(username), '^@+', ''), '')
    `,
  );
  return result.rowCount ?? 0;
}

export async function loadAudience(): Promise<AudienceSnapshot> {
  const peopleResult = await query<{ telegram_id: number; username: string | null; created_at: Date | string }>(
    'SELECT telegram_id, username, created_at FROM users ORDER BY created_at, telegram_id',
  );
  const groupsResult = await query<{
    chat_id: number;
    title: string;
    bot_present: boolean;
    added_at: Date | string | null;
    removed_at: Date | string | null;
  }>(
    `
    SELECT chat_id, title, bot_present, added_at, removed_at
    FROM chats
    ORDER BY COALESCE(added_at, created_at), chat_id
    `,
  );
  const people = peopleResult.rows.map((row) => ({
    telegramId: Number(row.telegram_id),
    username: storedUsername(row.username),
    addedAt: toIso(row.created_at),
  }));
  const groups = groupsResult.rows.map((row) => ({
    chatId: Number(row.chat_id),
    title: row.title ?? '',
    present: row.bot_present !== false,
    addedAt: row.added_at ? toIso(row.added_at) : null,
    removedAt: row.removed_at ? toIso(row.removed_at) : null,
  }));
  const withUsername = people.filter((person) => person.username).length;
  const groupsNow = groups.filter((group) => group.present).length;
  return {
    users: people.length,
    withUsername,
    withoutUsername: people.length - withUsername,
    groupsNow,
    groupsLeft: groups.length - groupsNow,
    people,
    groups,
  };
}

const CHAT_DATES_FLAG = 'chat_presence_dates_backfilled';

/** Один раз переносит уже известные беседы на новые даты. Повторный запуск даты не двигает. */
export async function backfillChatPresenceDates(): Promise<void> {
  const existing = await query<{ value: string }>('SELECT value FROM app_meta WHERE key = $1', [CHAT_DATES_FLAG]);
  if (existing.rows[0]) {
    return;
  }
  await query('UPDATE chats SET added_at = created_at WHERE added_at IS NULL');
  await query('UPDATE chats SET removed_at = updated_at WHERE bot_present = false AND removed_at IS NULL');
  await query('INSERT INTO app_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [
    CHAT_DATES_FLAG,
    nowIso(),
  ]);
}

/** Создаёт беседу, если её ещё нет, и пишет, состоит бот в ней или уже вышел. */
async function loadLockedChat(client: DbClient, chatId: number): Promise<ChatRecord | undefined> {
  if (!(await lockChatRow(client, chatId))) {
    return undefined;
  }
  return loadChat(client, chatId);
}

export async function ensureChatPresence(chatId: number, title: string, present: boolean): Promise<ChatRecord> {
  return withTransaction(async (client) => {
    const timestamp = nowIso();
    const existing = await loadLockedChat(client, chatId);
    if (!existing) {
      const chat = blankChat(chatId, title, timestamp, present);
      if (await createChat(client, chat)) {
        return chat;
      }
      const raced = await loadLockedChat(client, chatId);
      if (!raced) {
        throw new Error(`Не создала беседу ${chatId}`);
      }
      return raced;
    }
    const presenceChanged = notePresence(existing, present, timestamp);
    const titleChanged = Boolean(title) && existing.title !== title;
    if (!presenceChanged && !titleChanged) {
      return existing;
    }
    if (title) {
      existing.title = title;
    }
    existing.updatedAt = timestamp;
    await insertChat(client, existing, false);
    return existing;
  });
}

export async function setChatPresent(chatId: number, present: boolean): Promise<void> {
  await withTransaction(async (client) => {
    const existing = await loadLockedChat(client, chatId);
    const timestamp = nowIso();
    if (!existing || !notePresence(existing, present, timestamp)) {
      return;
    }
    existing.updatedAt = timestamp;
    await insertChat(client, existing, false);
  });
}

function absorbMigratedChat(to: ChatRecord, from: ChatRecord, timestamp: string): void {
  const toIsBlank = to.memberIds.length === 0;
  to.memberIds = [...new Set([...from.memberIds, ...to.memberIds])];
  if (toIsBlank) {
    to.mode = from.mode;
    to.customDays = from.customDays;
    to.digestHour = from.digestHour;
    to.digestMinute = from.digestMinute;
    to.digestSchedule = from.digestSchedule;
    to.eventsHour = from.eventsHour;
    to.eventsMinute = from.eventsMinute;
    to.eventsSchedule = from.eventsSchedule;
    to.digestDaysMode = from.digestDaysMode;
    to.timeZone = from.timeZone;
    to.lastDigestOn = from.lastDigestOn;
    to.lastHolidayOn = from.lastHolidayOn;
    to.lastMilestoneOn = from.lastMilestoneOn;
    to.lastTomorrowOn = from.lastTomorrowOn;
  } else {
    if (!to.lastDigestOn && from.lastDigestOn) {
      to.lastDigestOn = from.lastDigestOn;
    }
    if (!to.lastHolidayOn && from.lastHolidayOn) {
      to.lastHolidayOn = from.lastHolidayOn;
    }
    if (!to.lastMilestoneOn && from.lastMilestoneOn) {
      to.lastMilestoneOn = from.lastMilestoneOn;
    }
    if (!to.lastTomorrowOn && from.lastTomorrowOn) {
      to.lastTomorrowOn = from.lastTomorrowOn;
    }
    to.digestHour = normalizeDigestHour(to.digestHour ?? from.digestHour);
    to.eventsHour = normalizeDigestHour(to.eventsHour ?? from.eventsHour);
  }
  to.addedAt = earlierIso(to.addedAt, from.addedAt);
  to.botPresent = to.botPresent || from.botPresent;
  to.removedAt = to.botPresent ? null : laterIso(to.removedAt, from.removedAt);
  to.updatedAt = timestamp;
}

/** Telegram upgrades group → supergroup; old id must be replaced in storage. */
export async function migrateChatId(fromId: number, toId: number): Promise<void> {
  if (fromId === toId) {
    return;
  }
  const ordered = fromId < toId ? [fromId, toId] : [toId, fromId];
  await withTransaction(async (client) => {
    await client.query('SELECT chat_id FROM chats WHERE chat_id = ANY($1::bigint[]) ORDER BY chat_id FOR UPDATE', [
      ordered,
    ]);
    const from = await loadChat(client, fromId);
    if (!from) {
      return;
    }
    const to = await loadChat(client, toId);
    const timestamp = nowIso();
    if (to) {
      absorbMigratedChat(to, from, timestamp);
      await insertChat(client, to, true);
      await client.query(
        `
        INSERT INTO chat_sent_notices (chat_id, day, kind, notice_key)
        SELECT $2, day, kind, notice_key
        FROM chat_sent_notices
        WHERE chat_id = $1
        ON CONFLICT DO NOTHING
        `,
        [fromId, toId],
      );
      await client.query('DELETE FROM chats WHERE chat_id = $1', [fromId]);
    } else {
      await client.query('UPDATE chats SET chat_id = $2, updated_at = $3 WHERE chat_id = $1', [
        fromId,
        toId,
        timestamp,
      ]);
    }

    await client.query(`UPDATE app_meta SET value = $2 WHERE key = 'admin_chat_id' AND value = $1`, [
      String(fromId),
      String(toId),
    ]);
  });
}

export async function ensureChat(chatId: number, title: string): Promise<ChatRecord> {
  return withTransaction(async (client) => {
    const timestamp = nowIso();
    const existing = await loadLockedChat(client, chatId);
    if (existing) {
      const nextTitle = title || existing.title;
      const rejoined = notePresence(existing, true, timestamp);
      if (existing.title !== nextTitle || rejoined) {
        existing.title = nextTitle;
        existing.updatedAt = timestamp;
        await insertChat(client, existing, false);
      }
      return existing;
    }

    const chat = blankChat(chatId, title, timestamp);
    if (await createChat(client, chat)) {
      return chat;
    }
    const raced = await loadLockedChat(client, chatId);
    if (!raced) {
      throw new Error(`Не создала беседу ${chatId}`);
    }
    return raced;
  });
}

export async function addChatMember(chatId: number, title: string, telegramId: number): Promise<void> {
  await ensureChat(chatId, title);
  await patchChat(chatId, (chat) => {
    if (title) {
      chat.title = title;
    }
    if (!chat.memberIds.includes(telegramId)) {
      chat.memberIds.push(telegramId);
    }
  });
}

export async function removeChatMembers(chatId: number, telegramIds: number[]): Promise<void> {
  if (telegramIds.length === 0) {
    return;
  }
  const drop = new Set(telegramIds);
  await patchChat(chatId, (chat) => {
    chat.memberIds = chat.memberIds.filter((id) => !drop.has(id));
  });
}

export async function setChatDigestDaysMode(
  chatId: number,
  title: string,
  mode: DigestDaysMode,
): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  return (
    (await patchChat(chatId, (chat) => {
      chat.digestDaysMode = normalizeDigestDaysMode(mode);
      if (title) {
        chat.title = title;
      }
    })) ?? (await ensureChat(chatId, title))
  );
}

export async function setChatDigestSchedule(
  chatId: number,
  title: string,
  schedule: AutoSchedule,
): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  const normalized = normalizeAutoSchedule(schedule);
  return (
    (await patchChat(chatId, (chat) => {
      chat.digestSchedule = normalized;
      if (title) {
        chat.title = title;
      }
    })) ?? (await ensureChat(chatId, title))
  );
}

export async function setChatEventsSchedule(
  chatId: number,
  title: string,
  schedule: AutoSchedule,
): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  const normalized = normalizeAutoSchedule(schedule);
  return (
    (await patchChat(chatId, (chat) => {
      chat.eventsSchedule = normalized;
      if (title) {
        chat.title = title;
      }
    })) ?? (await ensureChat(chatId, title))
  );
}

export async function setChatDigestClock(
  chatId: number,
  title: string,
  hour: number,
  minute: number,
): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  const normalizedHour = normalizeDigestHour(hour);
  const normalizedMinute = normalizeClockMinute(minute);
  return (
    (await patchChat(chatId, (chat) => {
      chat.digestHour = normalizedHour;
      chat.digestMinute = normalizedMinute;
      if (title) {
        chat.title = title;
      }
    })) ?? (await ensureChat(chatId, title))
  );
}

export async function setChatTimeZone(chatId: number, title: string, timeZone: string): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  const normalized = normalizeTimeZone(timeZone);
  return (
    (await patchChat(chatId, (chat) => {
      chat.timeZone = normalized;
      if (title) {
        chat.title = title;
      }
    })) ?? (await ensureChat(chatId, title))
  );
}

export async function setChatEventsClock(
  chatId: number,
  title: string,
  hour: number,
  minute: number,
): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  const normalizedHour = normalizeDigestHour(hour);
  const normalizedMinute = normalizeClockMinute(minute);
  return (
    (await patchChat(chatId, (chat) => {
      chat.eventsHour = normalizedHour;
      chat.eventsMinute = normalizedMinute;
      if (title) {
        chat.title = title;
      }
    })) ?? (await ensureChat(chatId, title))
  );
}

type ChatHourField = 'digestHour' | 'eventsHour';
type ChatDayField = 'lastDigestOn' | 'lastHolidayOn' | 'lastMilestoneOn' | 'lastTomorrowOn';

async function setChatHour(chatId: number, title: string, hour: number, field: ChatHourField): Promise<ChatRecord> {
  await ensureChat(chatId, title);
  const normalized = normalizeDigestHour(hour);
  const patched = await patchChat(chatId, (chat) => {
    chat[field] = normalized;
    if (title) {
      chat.title = title;
    }
  });
  return patched ?? (await ensureChat(chatId, title));
}

const CHAT_DAY_COLUMN: Record<ChatDayField, string> = {
  lastDigestOn: 'last_digest_on',
  lastHolidayOn: 'last_holiday_on',
  lastMilestoneOn: 'last_milestone_on',
  lastTomorrowOn: 'last_tomorrow_on',
};

async function markChatDay(chatId: number, field: ChatDayField, day: string): Promise<void> {
  const column = CHAT_DAY_COLUMN[field];
  await query(`UPDATE chats SET ${column} = $2, updated_at = now() WHERE chat_id = $1`, [chatId, day]);
}

export async function setChatDigestHour(chatId: number, title: string, hour: number): Promise<ChatRecord> {
  return setChatHour(chatId, title, hour, 'digestHour');
}

export async function setChatEventsHour(chatId: number, title: string, hour: number): Promise<ChatRecord> {
  return setChatHour(chatId, title, hour, 'eventsHour');
}

export async function markChatDigest(chatId: number, day: string): Promise<void> {
  await markChatDay(chatId, 'lastDigestOn', day);
}

export async function markChatHoliday(chatId: number, day: string): Promise<void> {
  await markChatDay(chatId, 'lastHolidayOn', day);
}

export async function markChatMilestone(chatId: number, day: string): Promise<void> {
  await markChatDay(chatId, 'lastMilestoneOn', day);
}


export async function upsertUser(input: {
  telegramId: number;
  username?: string | null;
  firstName?: string | null;
}): Promise<UserRecord> {
  return withUserWriteLock(input.telegramId, () =>
    withTransaction(async (client) => {
      await loadUser(client, input.telegramId, true);
      return writeUserIdentity(client, input);
    }),
  );
}

export async function updateUser(
  telegramId: number,
  mutate: (current: UserRecord) => UserRecord,
): Promise<UserRecord | undefined> {
  return withUserWriteLock(telegramId, () =>
    withTransaction(async (client) => {
      const current = await loadUser(client, telegramId, true);
      if (!current) {
        return undefined;
      }
      const mutated = mutate(current);
      const next: UserRecord = {
        ...current,
        userName: mutated.userName,
        partnerName: mutated.partnerName,
        enlistmentDate: mutated.enlistmentDate,
        demobilizationDate: mutated.demobilizationDate,
        timeZone: normalizeTimeZone(mutated.timeZone),
        events: normalizeEvents(mutated.events),
        updatedAt: nowIso(),
      };
      return writeUserProfile(client, next);
    }),
  );
}

export async function saveUser(user: UserRecord): Promise<UserRecord> {
  const saved = await updateUser(user.telegramId, () => user);
  if (saved) {
    return saved;
  }
  const next = {
    ...user,
    updatedAt: nowIso(),
    events: normalizeEvents(user.events),
    timeZone: normalizeTimeZone(user.timeZone),
  };
  return withUserWriteLock(user.telegramId, () =>
    withTransaction(async (client) => {
      await loadUser(client, user.telegramId, true);
      return writeUserProfile(client, next);
    }),
  );
}

export async function clearUserData(telegramId: number): Promise<UserRecord | undefined> {
  return withUserWriteLock(telegramId, () =>
    withTransaction(async (client) => {
      const existing = await loadUser(client, telegramId, true);
      if (!existing) {
        return undefined;
      }
      const user: UserRecord = {
        ...existing,
        userName: '',
        partnerName: '',
        enlistmentDate: null,
        demobilizationDate: null,
        events: emptyEvents(),
        updatedAt: nowIso(),
      };
      const saved = await writeUserProfile(client, user);
      await client.query('DELETE FROM chat_members WHERE telegram_id = $1', [telegramId]);
      return saved;
    }),
  );
}

export async function seedKnownEvents(): Promise<void> {
  const next = JSON.stringify(KNOWN_EVENTS);
  const existing = await query<{ value: string }>('SELECT value FROM app_meta WHERE key = $1', ['known_events']);
  if (existing.rows[0]?.value === next) {
    return;
  }
  await query(
    `
    INSERT INTO app_meta (key, value) VALUES ('known_events', $1)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    `,
    [next],
  );
}

export async function addPendingFeedback(feedback: PendingFeedback): Promise<void> {
  await query(
    `
    INSERT INTO pending_feedback (from_id, from_name, from_username, kind, body, created_at)
    VALUES ($1, $2, $3, $4, $5, $6)
    `,
    [feedback.fromId, feedback.fromName, feedback.fromUsername, feedback.kind, feedback.text, feedback.createdAt],
  );
}

function importedIsoDay(value: string | null, telegramId: number, label: string): string | null {
  if (!value) {
    return null;
  }
  if (fromIsoDay(value)) {
    return value;
  }
  console.warn(`Импорт: у ${telegramId} дата ${label} «${value}» не разобралась, поле пустое`);
  return null;
}

function userFromJson(key: string, value: unknown): UserRecord {
  const record = asRecord(value);
  if (!record) {
    throw new Error(`В store.json пользователь ${key} записан не объектом`);
  }
  const telegramId = asFiniteNumber(record.telegramId) ?? asFiniteNumber(key);
  if (telegramId === null) {
    throw new Error(`В store.json у пользователя ${key} нет telegramId`);
  }
  const timestamp = nowIso();
  return {
    telegramId,
    username: storedUsername(asText(record.username)),
    firstName: asText(record.firstName)?.trim() || 'друг',
    userName: asText(record.userName) ?? '',
    partnerName: asText(record.partnerName) ?? '',
    enlistmentDate: importedIsoDay(asText(record.enlistmentDate), telegramId, 'призыва'),
    demobilizationDate: importedIsoDay(asText(record.demobilizationDate), telegramId, 'дембеля'),
    timeZone: normalizeTimeZone(asText(record.timeZone)),
    events: normalizeEvents(record.events),
    createdAt: asText(record.createdAt) ?? timestamp,
    updatedAt: asText(record.updatedAt) ?? timestamp,
  };
}

function chatFromJson(key: string, value: unknown): ChatRecord {
  const record = asRecord(value);
  if (!record) {
    throw new Error(`В store.json чат ${key} записан не объектом`);
  }
  const chatId = asFiniteNumber(record.chatId) ?? asFiniteNumber(key);
  if (chatId === null) {
    throw new Error(`В store.json у чата ${key} нет chatId`);
  }
  const timestamp = nowIso();
  const memberIds = Array.isArray(record.memberIds)
    ? record.memberIds.map(asFiniteNumber).filter((id): id is number => id !== null)
    : [];
  const digestHour = normalizeDigestHour(record.digestHour);
  const mode = normalizeMode(record.mode);
  const customDays =
    typeof record.customDays === 'number' && Number.isFinite(record.customDays) ? Math.trunc(record.customDays) : 14;
  const legacySchedule = scheduleFromLegacyMode(mode, customDays);
  return normalizeChat({
    chatId,
    title: asText(record.title) ?? '',
    botPresent: typeof record.botPresent === 'boolean' ? record.botPresent : true,
    addedAt: asText(record.addedAt) ?? (record.botPresent === false ? null : asText(record.createdAt) ?? timestamp),
    removedAt: asText(record.removedAt) ?? (record.botPresent === false ? asText(record.updatedAt) : null),
    mode,
    customDays,
    digestHour,
    digestMinute: 0,
    digestSchedule: legacySchedule,
    eventsHour: normalizeDigestHour(record.eventsHour ?? digestHour),
    eventsMinute: 0,
    eventsSchedule: legacySchedule,
    digestDaysMode: normalizeDigestDaysMode(record.digestDaysMode),
    timeZone: normalizeTimeZone(asText(record.timeZone)),
    memberIds: [...new Set(memberIds)],
    lastDigestOn: asText(record.lastDigestOn),
    lastHolidayOn: asText(record.lastHolidayOn),
    lastMilestoneOn: asText(record.lastMilestoneOn),
    lastTomorrowOn: asText(record.lastTomorrowOn),
    createdAt: asText(record.createdAt) ?? timestamp,
    updatedAt: asText(record.updatedAt) ?? timestamp,
  });
}

function feedbackFromJson(value: unknown, index: number): PendingFeedback {
  const record = asRecord(value);
  if (!record) {
    throw new Error(`В store.json отзыв ${index} записан не объектом`);
  }
  const fromId = asFiniteNumber(record.fromId);
  if (fromId === null) {
    throw new Error(`В store.json у отзыва ${index} нет fromId`);
  }
  return {
    id: '0',
    fromId,
    fromName: asText(record.fromName) ?? '',
    fromUsername: asText(record.fromUsername),
    kind: asText(record.kind) ?? 'idea',
    text: asText(record.text) ?? '',
    createdAt: asText(record.createdAt) ?? nowIso(),
  };
}

export async function importJsonStore(raw: unknown): Promise<ImportResult> {
  const data = asRecord(raw);
  if (!data) {
    throw new Error('store.json должен быть объектом');
  }
  const usersRaw = asRecord(data.users) ?? {};
  const chatsRaw = asRecord(data.chats) ?? {};
  const feedbackRaw = Array.isArray(data.pendingFeedback) ? data.pendingFeedback : [];
  const users = Object.entries(usersRaw).map(([key, value]) => userFromJson(key, value));
  const chats = Object.entries(chatsRaw).map(([key, value]) => chatFromJson(key, value));
  const feedback = feedbackRaw.map((item, index) => feedbackFromJson(item, index));
  const adminChatId = asFiniteNumber(data.adminChatId);

  return withTransaction(async (client) => {
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [JSON_IMPORT_FLAG]);
    const existing = await client.query<{ value: string }>('SELECT value FROM app_meta WHERE key = $1', [
      JSON_IMPORT_FLAG,
    ]);
    const stamp = existing.rows[0]?.value;
    if (stamp) {
      return { status: 'already', at: stamp };
    }

    for (const user of users) {
      await writeUser(client, user);
    }
    for (const chat of chats) {
      await insertChat(client, chat, true);
    }
    for (const item of feedback) {
      await client.query(
        `
        INSERT INTO pending_feedback (from_id, from_name, from_username, kind, body, created_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [item.fromId, item.fromName, item.fromUsername, item.kind, item.text, item.createdAt],
      );
    }
    if (adminChatId !== null) {
      await client.query(
        `
        INSERT INTO app_meta (key, value) VALUES ('admin_chat_id', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        `,
        [String(adminChatId)],
      );
    }
    if (data.knownEvents !== undefined && data.knownEvents !== null) {
      await client.query(
        `
        INSERT INTO app_meta (key, value) VALUES ('known_events', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        `,
        [JSON.stringify(data.knownEvents)],
      );
    }

    const importedAt = nowIso();
    await client.query('INSERT INTO app_meta (key, value) VALUES ($1, $2)', [JSON_IMPORT_FLAG, importedAt]);
    return { status: 'imported', users: users.length, chats: chats.length, feedback: feedback.length };
  });
}
