import {
  DIARY_TAG_LIMIT,
  DIARY_TAG_MAX_LENGTH,
  type DiaryDocument,
  type DiaryEntry,
  type DiaryListItem,
} from '@/types/diary';
import { TRACKER_MOOD_LIMIT, isTrackerMood, type TrackerMood } from '@/types/trackers';

export const DIARY_PERSONAL_DATE_INDEX = 'diary_entries_personal_date';

export type LetterOpenState = 'draft' | 'locked' | 'readable';

export function normalizeDiaryTag(raw: string): string | null {
  const trimmed = raw.replace(/\s+/g, ' ').trim().replace(/^#+/, '').trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, DIARY_TAG_MAX_LENGTH);
}

export function addDiaryTag(tags: string[], raw: string): string[] {
  const next = normalizeDiaryTag(raw);
  if (!next) {
    return tags;
  }
  const key = next.toLocaleLowerCase('ru');
  if (tags.some((tag) => tag.toLocaleLowerCase('ru') === key)) {
    return tags;
  }
  if (tags.length >= DIARY_TAG_LIMIT) {
    return tags;
  }
  return [...tags, next];
}

const INLINE_TAG_RE = /#([A-Za-zА-Яа-яЁё0-9_-]+)/g;

/** Собирает #теги из сплошного текста, без отдельного поля */
export function extractDiaryTagsFromText(text: string): string[] {
  let tags: string[] = [];
  INLINE_TAG_RE.lastIndex = 0;
  for (const match of text.matchAll(INLINE_TAG_RE)) {
    tags = addDiaryTag(tags, match[1] ?? '');
  }
  return tags;
}

export function extractDiaryTagsFromDocument(document: DiaryDocument | null | undefined): string[] {
  if (!document || !Array.isArray(document.blocks)) {
    return [];
  }

  const text = document.blocks
    .map((block) => {
      if (block?.type !== 'paragraph' || !Array.isArray(block.spans)) {
        return '';
      }
      return block.spans.map((span) => (typeof span?.text === 'string' ? span.text : '')).join('');
    })
    .join('\n');
  return extractDiaryTagsFromText(text);
}

export function parseDiaryTagsJson(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    let tags: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') {
        continue;
      }
      tags = addDiaryTag(tags, item);
    }
    return tags;
  } catch {
    return [];
  }
}

export function serializeDiaryTags(tags: string[]): string {
  return JSON.stringify(parseDiaryTagsJson(JSON.stringify(tags)));
}

export function parseDiaryMoodsJson(raw: string | null | undefined): TrackerMood[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    const moods: TrackerMood[] = [];
    for (const item of parsed) {
      if (!isTrackerMood(item) || moods.includes(item)) {
        continue;
      }
      moods.push(item);
      if (moods.length >= TRACKER_MOOD_LIMIT) {
        break;
      }
    }
    return moods;
  } catch {
    return [];
  }
}

export function serializeDiaryMoods(moods: TrackerMood[]): string {
  return JSON.stringify(parseDiaryMoodsJson(JSON.stringify(moods)));
}

export function filterPersonalFeed(
  entries: readonly DiaryEntry[],
  selectedDate: string | null,
): DiaryEntry[] {
  const personal = entries.filter((entry) => entry.kind === 'personal');
  if (!selectedDate) {
    return personal;
  }
  return personal.filter((entry) => entry.entryDate === selectedDate);
}

export function compareDiaryLettersForBook(
  left: Pick<DiaryEntry, 'entryDate' | 'updatedAt'>,
  right: Pick<DiaryEntry, 'entryDate' | 'updatedAt'>,
): number {
  const byDate = left.entryDate.localeCompare(right.entryDate);
  if (byDate !== 0) {
    return byDate;
  }
  return left.updatedAt.localeCompare(right.updatedAt);
}

/** Не затирает уже показанное превью, если свежий запрос ещё не успел его дописать. */
export function mergeDiaryListPreviews(
  current: readonly DiaryListItem[],
  incoming: readonly DiaryListItem[],
): DiaryListItem[] {
  if (current.length === 0) {
    return incoming as DiaryListItem[];
  }

  const known = new Map(current.map((entry) => [entry.id, entry.preview]));
  return incoming.map((entry) => {
    if (entry.previewReady || entry.preview) {
      return entry;
    }
    const preview = known.get(entry.id);
    if (!preview) {
      return entry;
    }
    return { ...entry, preview };
  });
}

export function countSealedLetters(entries: readonly Pick<DiaryEntry, 'kind' | 'sealed'>[]): number {
  return entries.filter((entry) => entry.kind === 'letter' && entry.sealed).length;
}

export function letterOpenState(sealed: boolean, afterDemobilization: boolean): LetterOpenState {
  if (!sealed) {
    return 'draft';
  }
  return afterDemobilization ? 'readable' : 'locked';
}

export function diaryEntriesNeedRebuild(input: {
  columns: readonly string[];
  indexes: readonly { name: string; unique: boolean; partial: boolean; origin?: string }[];
}): boolean {
  const columns = new Set(input.columns);
  if (!columns.has('tags_json') || !columns.has('moods_json') || !columns.has('sealed')) {
    return true;
  }

  const hasOldUnique = input.indexes.some(
    (index) => index.unique && !index.partial && index.origin !== 'pk',
  );
  return hasOldUnique;
}
