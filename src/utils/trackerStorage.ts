import {
  type CallEntry,
  type CallsStorage,
  DEFAULT_CALLS_STORAGE,
  DEFAULT_MEETINGS_STORAGE,
  type MeetingEntry,
  type MeetingMediaItem,
  type MeetingsStorage,
  normalizeMoods,
  TRACKER_STORAGE_VERSION,
  type TrackerMood,
} from '@/types/trackers';
import { isDateKey, parseTimeToMinutes } from '@/utils/meetingTime';

export class TrackerStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TrackerStorageError';
  }
}

export function serializeCallsStorage(storage: CallsStorage): string {
  return JSON.stringify({ version: TRACKER_STORAGE_VERSION, entries: storage.entries });
}

export function serializeMeetingsStorage(storage: MeetingsStorage): string {
  return JSON.stringify({ version: TRACKER_STORAGE_VERSION, entries: storage.entries });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function optionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function requireId(value: unknown, kind: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TrackerStorageError(`В записи ${kind} нет id`);
  }
  return value;
}

function requireDate(value: unknown, kind: string): string {
  if (typeof value !== 'string' || !isDateKey(value)) {
    throw new TrackerStorageError(`В записи ${kind} битая дата`);
  }
  return value;
}

function requireDuration(value: unknown, kind: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TrackerStorageError(`В записи ${kind} битая длительность`);
  }
  return value;
}

function requireCreatedAt(value: unknown, date: string): string {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return `${date}T00:00:00.000Z`;
}

function parseMoods(record: Record<string, unknown>): TrackerMood[] | undefined {
  const moods = Array.isArray(record.moods)
    ? record.moods.filter((item): item is TrackerMood => typeof item === 'string')
    : undefined;
  const legacy = typeof record.mood === 'string' ? (record.mood as TrackerMood) : undefined;
  return normalizeMoods(moods as TrackerMood[] | undefined, legacy);
}

function parseMediaItems(record: Record<string, unknown>): MeetingMediaItem[] | undefined {
  if (Array.isArray(record.mediaItems) && record.mediaItems.length > 0) {
    const items: MeetingMediaItem[] = [];
    for (const raw of record.mediaItems) {
      const item = asRecord(raw);
      if (!item || typeof item.uri !== 'string' || !item.uri.trim()) {
        throw new TrackerStorageError('В встрече битый файл');
      }
      if (item.type !== 'photo' && item.type !== 'video') {
        throw new TrackerStorageError('В встрече неизвестный тип файла');
      }
      items.push({ uri: item.uri, type: item.type });
    }
    return items;
  }

  if (typeof record.mediaUri === 'string' && record.mediaUri && (record.mediaType === 'photo' || record.mediaType === 'video')) {
    return [{ uri: record.mediaUri, type: record.mediaType }];
  }

  return undefined;
}

function migrateCallEntry(value: unknown): CallEntry {
  const record = asRecord(value);
  if (!record) {
    throw new TrackerStorageError('Запись звонка повреждена');
  }

  const date = requireDate(record.date, 'звонка');
  const entry: CallEntry = {
    id: requireId(record.id, 'звонка'),
    date,
    durationSeconds: requireDuration(record.durationSeconds, 'звонка'),
    createdAt: requireCreatedAt(record.createdAt, date),
  };

  const title = optionalText(record.title);
  if (title) {
    entry.title = title;
  }
  const moods = parseMoods(record);
  if (moods) {
    entry.moods = moods;
  }
  if (typeof record.audioUri === 'string' && record.audioUri) {
    entry.audioUri = record.audioUri;
  }
  const audioName = optionalText(record.audioName);
  if (audioName) {
    entry.audioName = audioName;
  }
  const impressions = optionalText(record.impressions) ?? optionalText(record.note);
  if (impressions) {
    entry.impressions = impressions;
  }
  return entry;
}

function migrateMeetingEntry(value: unknown): MeetingEntry {
  const record = asRecord(value);
  if (!record) {
    throw new TrackerStorageError('Запись встречи повреждена');
  }

  const date = requireDate(record.date, 'встречи');
  const startTime = typeof record.startTime === 'string' ? record.startTime : undefined;
  const endTime = typeof record.endTime === 'string' ? record.endTime : undefined;
  if (startTime && parseTimeToMinutes(startTime) == null) {
    throw new TrackerStorageError('В встрече битое время начала');
  }
  if (endTime && parseTimeToMinutes(endTime) == null) {
    throw new TrackerStorageError('В встрече битое время конца');
  }

  const durationSeconds =
    record.durationSeconds == null ? 0 : requireDuration(record.durationSeconds, 'встречи');

  const entry: MeetingEntry = {
    id: requireId(record.id, 'встречи'),
    date,
    durationSeconds,
    createdAt: requireCreatedAt(record.createdAt, date),
  };

  const title = optionalText(record.title);
  if (title) {
    entry.title = title;
  }
  if (startTime) {
    entry.startTime = startTime;
  }
  if (endTime) {
    entry.endTime = endTime;
  }
  const moods = parseMoods(record);
  if (moods) {
    entry.moods = moods;
  }
  const mediaItems = parseMediaItems(record);
  if (mediaItems) {
    entry.mediaItems = mediaItems;
  }
  const impressions = optionalText(record.impressions) ?? optionalText(record.note);
  if (impressions) {
    entry.impressions = impressions;
  }
  return entry;
}

function parseStorageVersion(value: unknown): void {
  if (value == null) {
    return;
  }
  if (value !== TRACKER_STORAGE_VERSION) {
    throw new TrackerStorageError('Неизвестная версия хранилища трекера');
  }
}

function parseEntriesJson(raw: string | null): unknown {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new TrackerStorageError('Не удалось прочитать JSON трекера');
  }
}

export function parseCallsStorage(raw: string | null): CallsStorage {
  if (!raw) {
    return DEFAULT_CALLS_STORAGE;
  }

  const parsed = asRecord(parseEntriesJson(raw));
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new TrackerStorageError('Список звонков повреждён');
  }
  parseStorageVersion(parsed.version);
  return {
    version: TRACKER_STORAGE_VERSION,
    entries: parsed.entries.map((entry) => migrateCallEntry(entry)),
  };
}

export function parseMeetingsStorage(raw: string | null): MeetingsStorage {
  if (!raw) {
    return DEFAULT_MEETINGS_STORAGE;
  }

  const parsed = asRecord(parseEntriesJson(raw));
  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new TrackerStorageError('Список встреч повреждён');
  }
  parseStorageVersion(parsed.version);
  return {
    version: TRACKER_STORAGE_VERSION,
    entries: parsed.entries.map((entry) => migrateMeetingEntry(entry)),
  };
}
