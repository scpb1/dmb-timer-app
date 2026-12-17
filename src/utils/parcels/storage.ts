import { isAfter, startOfDay } from 'date-fns';

import {
  DEFAULT_PARCEL_SETTINGS,
  PARCEL_CONTENTS_MAX_LENGTH,
  PARCEL_NOTE_MAX_LENGTH,
  PARCEL_TITLE_MAX_LENGTH,
  isParcelKind,
  isParcelReminderInterval,
  isParcelStatus,
  type ParcelEntry,
  type ParcelFormData,
  type ParcelKind,
  type ParcelKindFilter,
  type ParcelSettings,
  type ParcelStatus,
  type ParcelStatusFilter,
  type ParcelsStorage,
} from '@/types/parcels';

import { fromParcelDateKey, isValidParcelDateKey, toParcelDateKey } from '@/utils/parcels/dates';
import { byParcelKind, nextParcelStatus } from '@/utils/parcels/labels';

function optionalTrimmed(value: string | undefined, maxLength: number): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, maxLength);
}

export function parseParcelsStorage(raw: string | null): ParcelsStorage {
  if (!raw) {
    return {
      entries: [],
      settings: { ...DEFAULT_PARCEL_SETTINGS },
    };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ParcelsStorage>;
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries
          .map((entry) => migrateParcelEntry(entry))
          .filter((entry): entry is ParcelEntry => entry !== null)
      : [];
    return {
      entries,
      settings: migrateParcelSettings(parsed.settings),
    };
  } catch {
    return {
      entries: [],
      settings: { ...DEFAULT_PARCEL_SETTINGS },
    };
  }
}

function migrateParcelSettings(raw: ParcelSettings | undefined): ParcelSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PARCEL_SETTINGS };
  }
  return {
    reminderEnabled: raw.reminderEnabled !== false,
    reminderIntervalDays: isParcelReminderInterval(raw.reminderIntervalDays)
      ? raw.reminderIntervalDays
      : DEFAULT_PARCEL_SETTINGS.reminderIntervalDays,
  };
}

function migrateParcelEntry(raw: unknown): ParcelEntry | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const entry = raw as Partial<ParcelEntry> & { date?: string };
  if (typeof entry.id !== 'string' || entry.id.length === 0) {
    return null;
  }
  if (!isParcelKind(entry.kind) || !isParcelStatus(entry.status)) {
    return null;
  }
  const contents = optionalTrimmed(entry.contents, PARCEL_CONTENTS_MAX_LENGTH);
  if (!contents) {
    return null;
  }
  const packingDate =
    (isValidParcelDateKey(entry.packingDate) ? entry.packingDate : undefined) ??
    (isValidParcelDateKey(entry.date) ? entry.date : undefined);
  if (!packingDate) {
    return null;
  }
  const sentDate = isValidParcelDateKey(entry.sentDate) ? entry.sentDate : undefined;
  const receivedDate = isValidParcelDateKey(entry.receivedDate) ? entry.receivedDate : undefined;
  const createdAt = typeof entry.createdAt === 'string' ? entry.createdAt : packingDate;
  const updatedAt = typeof entry.updatedAt === 'string' ? entry.updatedAt : createdAt;

  return {
    id: entry.id,
    kind: entry.kind,
    status: entry.status,
    title: optionalTrimmed(entry.title, PARCEL_TITLE_MAX_LENGTH),
    contents,
    packingDate,
    sentDate: entry.status === 'packing' ? undefined : sentDate,
    receivedDate: entry.status === 'received' ? receivedDate : undefined,
    note: optionalTrimmed(entry.note, PARCEL_NOTE_MAX_LENGTH),
    createdAt,
    updatedAt,
  };
}

function compareDateKeys(left?: string, right?: string): number {
  if (left && right) {
    return left.localeCompare(right);
  }
  if (left) {
    return -1;
  }
  if (right) {
    return 1;
  }
  return 0;
}

export function validateParcelForm(form: ParcelFormData, today: Date = new Date()): string | null {
  const contents = form.contents.trim();
  if (!contents) {
    return 'Напишите, что внутри — коротко, своими словами';
  }
  if (contents.length > PARCEL_CONTENTS_MAX_LENGTH) {
    return `Про «что внутри» не длиннее ${PARCEL_CONTENTS_MAX_LENGTH} знаков`;
  }
  if (form.title.trim().length > PARCEL_TITLE_MAX_LENGTH) {
    return `Название не длиннее ${PARCEL_TITLE_MAX_LENGTH} знаков`;
  }
  if (form.note.trim().length > PARCEL_NOTE_MAX_LENGTH) {
    return `Заметка не длиннее ${PARCEL_NOTE_MAX_LENGTH} знаков`;
  }
  if (!form.packingDate) {
    return 'Укажите, с какого дня собираете';
  }

  const todayStart = startOfDay(today);
  if (isAfter(startOfDay(form.packingDate), todayStart)) {
    return 'Дата сбора не может быть в будущем';
  }

  if (form.status === 'packing') {
    return null;
  }

  if (!form.sentDate) {
    return byParcelKind(form.kind, 'Укажите, когда отнесли', 'Укажите дату отправки');
  }
  if (isAfter(startOfDay(form.sentDate), todayStart)) {
    return byParcelKind(
      form.kind,
      'Дата, когда отнесли, не может быть в будущем',
      'Дата отправки не может быть в будущем',
    );
  }
  if (isAfter(startOfDay(form.packingDate), startOfDay(form.sentDate))) {
    return byParcelKind(
      form.kind,
      'Нельзя отнести раньше, чем начали собирать',
      'Нельзя отправить раньше, чем начали собирать',
    );
  }

  if (form.status !== 'received') {
    return null;
  }

  if (!form.receivedDate) {
    return byParcelKind(form.kind, 'Укажите, когда принял', 'Укажите, когда дошла');
  }
  if (isAfter(startOfDay(form.receivedDate), todayStart)) {
    return byParcelKind(
      form.kind,
      'Дата, когда принял, не может быть в будущем',
      'Дата, когда дошла, не может быть в будущем',
    );
  }
  if (isAfter(startOfDay(form.sentDate), startOfDay(form.receivedDate))) {
    return byParcelKind(
      form.kind,
      'Нельзя принять раньше, чем отнесли',
      'Нельзя получить раньше отправки',
    );
  }

  return null;
}

export function parcelEntryFromForm(
  form: ParcelFormData,
  existing: Pick<ParcelEntry, 'id' | 'createdAt'> | null,
  nowIso: string,
): ParcelEntry {
  const status = form.status;
  return {
    id: existing?.id ?? '',
    kind: form.kind,
    status,
    title: optionalTrimmed(form.title, PARCEL_TITLE_MAX_LENGTH),
    contents: form.contents.trim().slice(0, PARCEL_CONTENTS_MAX_LENGTH),
    packingDate: toParcelDateKey(form.packingDate ?? new Date()),
    sentDate:
      status === 'packing' || !form.sentDate ? undefined : toParcelDateKey(form.sentDate),
    receivedDate:
      status === 'received' && form.receivedDate
        ? toParcelDateKey(form.receivedDate)
        : undefined,
    note: optionalTrimmed(form.note, PARCEL_NOTE_MAX_LENGTH),
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}

export function formFromParcelEntry(entry: ParcelEntry | null, kind: ParcelKind = 'parcel'): ParcelFormData {
  if (!entry) {
    const today = startOfDay(new Date());
    return {
      kind,
      status: 'packing',
      title: '',
      contents: '',
      packingDate: today,
      sentDate: null,
      receivedDate: null,
      note: '',
    };
  }

  return {
    kind: entry.kind,
    status: entry.status,
    title: entry.title ?? '',
    contents: entry.contents,
    packingDate: fromParcelDateKey(entry.packingDate),
    sentDate: entry.sentDate ? fromParcelDateKey(entry.sentDate) : null,
    receivedDate: entry.receivedDate ? fromParcelDateKey(entry.receivedDate) : null,
    note: entry.note ?? '',
  };
}

export function applyParcelStatusAdvance(
  entry: ParcelEntry,
  nextStatus: ParcelStatus,
  date: Date,
  today: Date = new Date(),
): { ok: true; entry: ParcelEntry } | { ok: false; error: string } {
  const expected = nextParcelStatus(entry.status);
  if (expected !== nextStatus) {
    return { ok: false, error: 'Этот шаг уже пройден или ещё рано' };
  }

  const form = formFromParcelEntry(entry);
  form.status = nextStatus;
  if (nextStatus === 'sent') {
    form.sentDate = date;
  }
  if (nextStatus === 'received') {
    form.receivedDate = date;
    if (!form.sentDate) {
      form.sentDate = fromParcelDateKey(entry.packingDate);
    }
  }

  const error = validateParcelForm(form, today);
  if (error) {
    return { ok: false, error };
  }

  return {
    ok: true,
    entry: parcelEntryFromForm(form, entry, entry.updatedAt),
  };
}

const STATUS_ORDER: Record<ParcelStatus, number> = {
  packing: 0,
  sent: 1,
  received: 2,
};

export function compareParcels(left: ParcelEntry, right: ParcelEntry): number {
  const byStatus = STATUS_ORDER[left.status] - STATUS_ORDER[right.status];
  if (byStatus !== 0) {
    return byStatus;
  }

  const leftDate = left.receivedDate ?? left.sentDate ?? left.packingDate;
  const rightDate = right.receivedDate ?? right.sentDate ?? right.packingDate;
  const byDate = compareDateKeys(rightDate, leftDate);
  if (byDate !== 0) {
    return byDate;
  }
  return right.updatedAt.localeCompare(left.updatedAt);
}

export function filterParcels(
  entries: ParcelEntry[],
  kindFilter: ParcelKindFilter,
  statusFilter: ParcelStatusFilter,
): ParcelEntry[] {
  return entries
    .filter((entry) => (kindFilter === 'all' ? true : entry.kind === kindFilter))
    .filter((entry) => (statusFilter === 'all' ? true : entry.status === statusFilter))
    .slice()
    .sort(compareParcels);
}

/** Кладёт удалённую запись обратно в текущий список, не откатывая остальные правки. */
export function restoreParcelEntry(storage: ParcelsStorage, entry: ParcelEntry): ParcelsStorage {
  if (storage.entries.some((item) => item.id === entry.id)) {
    return storage;
  }
  return {
    ...storage,
    entries: [...storage.entries, entry],
  };
}
