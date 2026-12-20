import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
} from 'date-fns';
import { ru } from 'date-fns/locale';

import { TELEGRAM_MESSAGE_LIMIT } from './limits';
import { escapeHtml } from './mention';
import { formatDays, fromIsoDay, MAX_SERVICE_DAYS, parseFullDate, toIsoDay } from './progress';
import {
  CATALOG_ID_ALIASES,
  GRADUATION_EVENT_ID,
  KNOWN_EVENTS,
  OATH_EVENT_ID,
  type CatalogEvent,
} from './knownEvents';

export type { CatalogKind, CatalogEvent } from './knownEvents';
export { GRADUATION_EVENT_ID, KNOWN_EVENTS, OATH_EVENT_ID };

export const EVENT_NAME_MAX_LENGTH = 80;
export const CUSTOM_EVENTS_MAX = 100;
export const ADD_CATALOG_PAYLOAD_PREFIX = 'ce_';
export const ANCHOR_EVENT_IDS = new Set(['k01', 'k76']);

export interface SavedEvent {
  id: string;
  name: string;
  kind: 'dpp' | 'ddd' | 'date';
  days?: number;
  date?: string;
}

export interface EventsStorage {
  addedCatalogIds: string[];
  hiddenCatalogIds: string[];
  customEvents: SavedEvent[];
  catalogDates: Record<string, string>;
}

export interface DisplayEvent {
  id: string;
  name: string;
  date: Date;
  isPast: boolean;
  removable: boolean;
}

const catalogById = new Map<string, CatalogEvent>();
const catalogByKey = new Map<string, CatalogEvent>();

for (const item of KNOWN_EVENTS) {
  catalogById.set(item.id, item);
  for (const key of nameKeys(item.name)) {
    if (!catalogByKey.has(key)) {
      catalogByKey.set(key, item);
    }
  }
  for (const alias of item.aliases ?? []) {
    for (const key of nameKeys(alias)) {
      if (!catalogByKey.has(key)) {
        catalogByKey.set(key, item);
      }
    }
  }
}

export function emptyEvents(): EventsStorage {
  return { addedCatalogIds: [], hiddenCatalogIds: [], customEvents: [], catalogDates: {} };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function resolveCatalogId(id: string): string {
  return CATALOG_ID_ALIASES[id] ?? id;
}

export function findKnownEventById(id: string): CatalogEvent | undefined {
  return catalogById.get(resolveCatalogId(id));
}

export function normalizeEvents(value: unknown): EventsStorage {
  if (!isPlainRecord(value)) {
    return emptyEvents();
  }
  const datesRaw = value.catalogDates;
  const catalogDates: Record<string, string> = {};
  if (isPlainRecord(datesRaw)) {
    const entries = Object.entries(datesRaw).sort(([left], [right]) => {
      const leftCanonical = left === resolveCatalogId(left) ? 1 : 0;
      const rightCanonical = right === resolveCatalogId(right) ? 1 : 0;
      return leftCanonical - rightCanonical;
    });
    for (const [rawId, date] of entries) {
      if (typeof date !== 'string' || !fromIsoDay(date)) {
        continue;
      }
      const canonical = resolveCatalogId(rawId);
      if (!findKnownEventById(canonical)) {
        continue;
      }
      if (catalogDates[canonical] && rawId !== canonical) {
        continue;
      }
      catalogDates[canonical] = date;
    }
  }
  const customRaw = Array.isArray(value.customEvents) ? value.customEvents : [];
  return {
    addedCatalogIds: uniqueIds(Array.isArray(value.addedCatalogIds) ? value.addedCatalogIds : []),
    hiddenCatalogIds: uniqueIds(Array.isArray(value.hiddenCatalogIds) ? value.hiddenCatalogIds : []),
    customEvents: customRaw.filter(isSavedEvent).slice(0, CUSTOM_EVENTS_MAX),
    catalogDates,
  };
}

function uniqueIds(values: unknown[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string' || !value) {
      continue;
    }
    const id = resolveCatalogId(value);
    if (!findKnownEventById(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function normalizeEventName(value: string): string {
  return value.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[–—]/g, '-').replace(/\s+/g, ' ');
}

export function sameEventName(left: string, right: string): boolean {
  return normalizeEventName(left) === normalizeEventName(right);
}

export function findKnownEvent(input: string): CatalogEvent | undefined {
  const key = normalizeEventName(input);
  return key ? catalogByKey.get(key) : undefined;
}

export function isAskCatalogEvent(item: CatalogEvent): boolean {
  return item.kind === 'ask';
}

export function isCatalogEnabled(item: CatalogEvent, storage: EventsStorage): boolean {
  const id = item.id;
  if (storage.hiddenCatalogIds.includes(id)) {
    return false;
  }
  if (isAskCatalogEvent(item)) {
    return Boolean(storage.catalogDates[id]) || storage.addedCatalogIds.includes(id);
  }
  if (item.onByDefault) {
    return true;
  }
  return storage.addedCatalogIds.includes(id);
}

export function withCatalogEnabled(storage: EventsStorage, id: string, date?: string): EventsStorage {
  const canonical = resolveCatalogId(id);
  const hiddenCatalogIds = storage.hiddenCatalogIds.filter((item) => item !== canonical);
  const addedCatalogIds = storage.addedCatalogIds.includes(canonical)
    ? storage.addedCatalogIds
    : [...storage.addedCatalogIds, canonical];
  const catalogDates = { ...storage.catalogDates };
  if (date) {
    catalogDates[canonical] = date;
  }
  return { ...storage, addedCatalogIds, hiddenCatalogIds, catalogDates };
}

export function withCatalogDisabled(storage: EventsStorage, id: string): EventsStorage {
  const canonical = resolveCatalogId(id);
  const catalogDates = { ...storage.catalogDates };
  delete catalogDates[canonical];
  return {
    ...storage,
    addedCatalogIds: storage.addedCatalogIds.filter((item) => item !== canonical),
    hiddenCatalogIds: storage.hiddenCatalogIds.includes(canonical)
      ? storage.hiddenCatalogIds
      : [...storage.hiddenCatalogIds, canonical],
    catalogDates,
  };
}

/** Свои события и присяга можно ставить и на день призыва, и на день дембеля. */
export function isOnServiceSpan(date: Date, enlistment: Date, demobilization: Date): boolean {
  const day = startOfDay(date).getTime();
  const enlist = startOfDay(enlistment).getTime();
  const demob = startOfDay(demobilization).getTime();
  return day >= enlist && day <= demob;
}

export function catalogDateFits(
  item: CatalogEvent,
  date: Date,
  enlistment: Date,
  demobilization: Date,
): boolean {
  const day = startOfDay(date).getTime();
  const enlist = startOfDay(enlistment).getTime();
  const demob = startOfDay(demobilization).getTime();
  if (item.kind === 'dpp' && item.days === 0) {
    return day === enlist;
  }
  if (item.kind === 'ddd' && item.days === 0) {
    return day === demob;
  }
  return day > enlist && day < demob;
}

/** Тот же календарный день, что и база. Если в месяце нет такого числа – последний день месяца. */
export function addCalendarMonthsClamped(base: Date, months: number): Date {
  const start = startOfDay(base);
  const first = new Date(start.getFullYear(), start.getMonth() + months, 1);
  const lastDay = endOfMonth(first).getDate();
  const day = Math.min(start.getDate(), lastDay);
  return startOfDay(new Date(first.getFullYear(), first.getMonth(), day));
}

export function catalogLineHint(item: CatalogEvent): string | null {
  if (item.kind === 'dpp' && item.days !== undefined) {
    const hint = `${formatDays(item.days)} после призыва`;
    return nameAlreadyStatesDays(item.name, item.days) ? null : hint;
  }
  if (item.kind === 'ddd' && item.days !== undefined) {
    const hint = `${formatDays(item.days)} до дембеля`;
    return nameAlreadyStatesDays(item.name, item.days) ? null : hint;
  }
  if (item.kind === 'equator') {
    return 'половина службы';
  }
  if (item.kind === 'month' && item.months !== undefined) {
    return 'тот же день месяца';
  }
  if (item.kind === 'demobMonth') {
    return 'месяц до дембеля';
  }
  return null;
}

function nameAlreadyStatesDays(name: string, days: number): boolean {
  return normalizeEventName(name).includes(normalizeEventName(formatDays(days)));
}

export function formatCatalogLine(item: CatalogEvent, botUsername?: string, number?: number): string {
  const title = escapeHtml(item.name);
  const name = botUsername
    ? `<a href="${catalogAddUrl(botUsername, item.id)}"><b>${title}</b></a>`
    : `<b>${title}</b>`;
  const labeled = number !== undefined ? `${number}. ${name}` : name;
  const hint = catalogLineHint(item);
  if (!hint) {
    return labeled;
  }
  return `${labeled} (${escapeHtml(hint)})`;
}

export function catalogAddUrl(botUsername: string, id: string): string {
  return `https://t.me/${botUsername}?start=${ADD_CATALOG_PAYLOAD_PREFIX}${id}`;
}

export function catalogIdFromStartPayload(payload: string): string | undefined {
  const raw = payload.trim().split(/[\s@]/, 1)[0] ?? '';
  if (!raw.startsWith(ADD_CATALOG_PAYLOAD_PREFIX)) {
    return undefined;
  }
  const id = raw.slice(ADD_CATALOG_PAYLOAD_PREFIX.length);
  return findKnownEventById(id)?.id;
}

export function availableCatalogEvents(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
): CatalogEvent[] {
  if (!enlistment || !demobilization) {
    return [];
  }
  const items: Array<{ item: CatalogEvent; time: number }> = [];
  for (const item of KNOWN_EVENTS) {
    if (isAskCatalogEvent(item) || isCatalogEnabled(item, storage)) {
      continue;
    }
    const date = catalogDate(item, enlistment, demobilization);
    if (!date || !catalogDateFits(item, date, enlistment, demobilization)) {
      continue;
    }
    items.push({ item, time: date.getTime() });
  }
  return items
    .sort((a, b) => a.time - b.time || a.item.name.localeCompare(b.item.name, 'ru'))
    .map((entry) => entry.item);
}

export function catalogMessages(
  items: CatalogEvent[],
  botUsername?: string,
): { parts: string[]; fitsOne: boolean; length: number } {
  const lines = items.map((item, index) => formatCatalogLine(item, botUsername, index + 1));
  const header = '<b>Я знаю эти события:</b>\n\n';
  const footer = catalogFooter(botUsername);
  const empty = '<b>Я знаю эти события:</b>\n\nСейчас из каталога ничего не осталось добавить.';
  if (lines.length === 0) {
    const text = `${empty}${footer}`;
    return { parts: [text], fitsOne: true, length: text.length };
  }
  const single = `${header}${lines.join('\n')}${footer}`;
  if (single.length <= TELEGRAM_MESSAGE_LIMIT) {
    return { parts: [single], fitsOne: true, length: single.length };
  }

  const parts: string[] = [];
  let chunk: string[] = [];
  let size = header.length;
  const pushChunk = (withFooter: boolean): void => {
    const body = chunk.join('\n');
    const tail = withFooter ? footer : '';
    const prefix = parts.length === 0 ? header : '';
    parts.push(`${prefix}${body}${tail}`);
    chunk = [];
    size = 0;
  };

  for (const line of lines) {
    const next = size + (chunk.length > 0 ? 1 : 0) + line.length;
    const reserve = TELEGRAM_MESSAGE_LIMIT - footer.length;
    if (chunk.length > 0 && next > reserve) {
      pushChunk(false);
    }
    chunk.push(line);
    size = (parts.length === 0 && chunk.length === 1 ? header.length : 0) + chunk.join('\n').length;
  }
  if (chunk.length > 0) {
    pushChunk(true);
  }
  return { parts, fitsOne: false, length: single.length };
}

function catalogFooter(botUsername?: string): string {
  const nameHint = '\n\nНапиши номер или название. Несколько номеров можно через запятую или пробел, например 1, 15, 18';
  const oath = catalogAskLink('присяги', OATH_EVENT_ID, botUsername);
  const graduation = catalogAskLink('выпускного', GRADUATION_EVENT_ID, botUsername);
  return `${nameHint}\n\nУкажи дату ${oath} и ${graduation}`;
}

function catalogAskLink(label: string, id: string, botUsername?: string): string {
  const text = escapeHtml(label);
  if (!botUsername) {
    return text;
  }
  return `<a href="${catalogAddUrl(botUsername, id)}">${text}</a>`;
}

export function parseEventWhen(
  input: string,
): { kind: 'date'; date: string } | { kind: 'dpp' | 'ddd'; days: number } | null {
  const trimmed = input.trim();
  const relative = /^(\d+)\s*(ддд|дпп)$/i.exec(normalizeEventName(trimmed));
  if (relative) {
    const days = Number(relative[1]);
    if (!Number.isInteger(days) || days < 0 || days > 2000) {
      return null;
    }
    const token = relative[2].toLocaleLowerCase('ru');
    if (token === 'дпп') {
      return { kind: 'dpp', days };
    }
    if (token === 'ддд') {
      return { kind: 'ddd', days };
    }
    return null;
  }
  const date = parseFullDate(trimmed);
  if (!date) {
    return null;
  }
  return { kind: 'date', date: toIsoDay(date) };
}

export const SAME_DAY_EVENT_JOIN = ' / ';

export function joinEventNames(names: string[]): string {
  return names.join(SAME_DAY_EVENT_JOIN);
}

export interface SameDayDisplayEvent {
  date: Date;
  names: string[];
  isPast: boolean;
  removable: boolean;
  ids: string[];
}

export function groupDisplayEventsByDay(events: DisplayEvent[]): SameDayDisplayEvent[] {
  const groups = new Map<number, SameDayDisplayEvent>();
  for (const event of events) {
    const day = startOfDay(event.date).getTime();
    let group = groups.get(day);
    if (!group) {
      group = {
        date: startOfDay(event.date),
        names: [],
        isPast: event.isPast,
        removable: event.removable,
        ids: [],
      };
      groups.set(day, group);
    }
    group.names.push(event.name);
    group.isPast = group.isPast && event.isPast;
    group.removable = group.removable || event.removable;
    group.ids.push(event.id);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      names: [...group.names].sort((a, b) => a.localeCompare(b, 'ru')),
    }))
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() ||
        joinEventNames(a.names).localeCompare(joinEventNames(b.names), 'ru'),
    );
}

export function buildDisplayEvents(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
  now: Date = new Date(),
): DisplayEvent[] {
  const today = startOfDay(now);
  const events: DisplayEvent[] = [];

  if (enlistment && demobilization) {
    const totalDays = differenceInCalendarDays(startOfDay(demobilization), startOfDay(enlistment));
    const spanOk = totalDays >= 1 && totalDays <= MAX_SERVICE_DAYS;
    for (const item of KNOWN_EVENTS) {
      if (!isCatalogEnabled(item, storage)) {
        continue;
      }
      if (!spanOk && item.id !== 'k01' && item.id !== 'k76') {
        continue;
      }
      const date = isAskCatalogEvent(item)
        ? askEventDate(item, storage)
        : catalogDate(item, enlistment, demobilization);
      if (!date) {
        continue;
      }
      if (!isAskCatalogEvent(item) && !catalogDateFits(item, date, enlistment, demobilization)) {
        continue;
      }
      if (isAskCatalogEvent(item) && !isOnServiceSpan(date, enlistment, demobilization)) {
        continue;
      }
      events.push({
        id: item.id,
        name: item.name,
        date,
        isPast: startOfDay(date) < today,
        removable: !ANCHOR_EVENT_IDS.has(item.id),
      });
    }
  }

  for (const custom of storage.customEvents) {
    const date = savedEventDate(custom, enlistment, demobilization);
    if (!date || (enlistment && demobilization && !isOnServiceSpan(date, enlistment, demobilization))) {
      continue;
    }
    events.push({
      id: custom.id,
      name: custom.name,
      date,
      isPast: startOfDay(date) < today,
      removable: true,
    });
  }

  return events.sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name, 'ru'));
}

function askEventDate(item: CatalogEvent, storage: EventsStorage): Date | null {
  const iso = storage.catalogDates[item.id];
  return iso ? fromIsoDay(iso) : null;
}

export function findNextUpcomingEvent(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
  today: Date,
): DisplayEvent | null {
  if (!enlistment || !demobilization) {
    return null;
  }
  const todayStart = startOfDay(today).getTime();
  for (const event of buildDisplayEvents(storage, enlistment, demobilization, today)) {
    if (startOfDay(event.date).getTime() >= todayStart) {
      return event;
    }
  }
  return null;
}

export function eventsInCalendarMonth(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
  monthAnchor: Date,
  today: Date,
): DisplayEvent[] {
  if (!enlistment || !demobilization) {
    return [];
  }
  const monthStart = startOfMonth(monthAnchor).getTime();
  const monthEnd = endOfMonth(monthAnchor).getTime();
  return buildDisplayEvents(storage, enlistment, demobilization, today).filter((event) => {
    const day = startOfDay(event.date).getTime();
    return day >= monthStart && day <= monthEnd;
  });
}

/** Кэш дня убран: ключ путал разных людей с одной парой дат службы. */
export function useEventDayCache(_enabled: boolean): void {
  return;
}

export function eventsOnDate(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
  day: Date,
): string[] {
  const today = startOfDay(day);
  const names: string[] = [];
  for (const event of buildDisplayEvents(storage, enlistment, demobilization, today)) {
    if (startOfDay(event.date).getTime() !== today.getTime()) {
      continue;
    }
    names.push(event.name);
  }
  return names;
}

export function customEventsOutsideSpan(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
): SavedEvent[] {
  if (!enlistment || !demobilization) {
    return [];
  }
  return storage.customEvents.filter((custom) => {
    const date = savedEventDate(custom, enlistment, demobilization);
    return !date || !isOnServiceSpan(date, enlistment, demobilization);
  });
}

export function askEventsOutsideSpan(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
): CatalogEvent[] {
  if (!enlistment || !demobilization) {
    return [];
  }
  const items: CatalogEvent[] = [];
  for (const item of KNOWN_EVENTS) {
    if (!isAskCatalogEvent(item) || !isCatalogEnabled(item, storage)) {
      continue;
    }
    const iso = storage.catalogDates[item.id];
    const date = iso ? fromIsoDay(iso) : null;
    if (!date || !isOnServiceSpan(date, enlistment, demobilization)) {
      items.push(item);
    }
  }
  return items;
}

export function formatEventLine(event: DisplayEvent, today: Date): string {
  return formatSameDayEventLine(
    {
      date: event.date,
      names: [event.name],
      isPast: event.isPast,
      removable: event.removable,
      ids: [event.id],
    },
    today,
  );
}

export function formatSameDayEventLine(group: SameDayDisplayEvent, today: Date): string {
  const day = startOfDay(group.date).getTime();
  const now = startOfDay(today).getTime();
  let emoji = '⏳';
  if (day < now) {
    emoji = '✅';
  } else if (day === now) {
    emoji = '🏅';
  }
  const title = escapeHtml(joinEventNames(group.names.map((name) => name.trim() || name)));
  const date = escapeHtml(format(group.date, 'd MMMM yyyy', { locale: ru }));
  return `${emoji} <b>${title}</b>\n${date}`;
}

export function catalogDate(
  item: CatalogEvent,
  enlistment: Date,
  demobilization: Date,
): Date | null {
  const enlist = startOfDay(enlistment);
  const demob = startOfDay(demobilization);
  if (demob < enlist) {
    return null;
  }

  let date: Date | null = null;
  if (item.kind === 'dpp' && item.days !== undefined) {
    date = addDays(enlist, item.days);
  } else if (item.kind === 'ddd' && item.days !== undefined) {
    date = addDays(demob, -item.days);
  } else if (item.kind === 'month' && item.months) {
    const monthDate = addCalendarMonthsClamped(enlist, item.months);
    date = monthDate < demob ? monthDate : null;
  } else if (item.kind === 'demobMonth') {
    date = addCalendarMonthsClamped(demob, -1);
  } else if (item.kind === 'equator') {
    date = addDays(enlist, Math.floor(differenceInCalendarDays(demob, enlist) / 2));
  } else if (item.kind === 'share' && item.share !== undefined && item.share > 0 && item.share < 1) {
    const total = differenceInCalendarDays(demob, enlist);
    date = addDays(enlist, Math.floor(total * item.share));
  }

  if (!date || date < enlist || date > demob) {
    return null;
  }
  return startOfDay(date);
}

export function savedEventDate(
  event: SavedEvent,
  enlistment: Date | null,
  demobilization: Date | null,
): Date | null {
  if (event.kind === 'date') {
    return event.date ? fromIsoDay(event.date) : null;
  }
  if (!enlistment || !demobilization || event.days === undefined) {
    return null;
  }
  return catalogDate(
    {
      id: event.id,
      name: event.name,
      kind: event.kind,
      days: event.days,
    },
    enlistment,
    demobilization,
  );
}

function nameKeys(name: string): string[] {
  const keys = [normalizeEventName(name)];
  for (const part of name.split(' / ')) {
    const key = normalizeEventName(part);
    if (key) {
      keys.push(key);
    }
  }
  return keys;
}

function isSavedKind(value: unknown): value is SavedEvent['kind'] {
  return value === 'dpp' || value === 'ddd' || value === 'date';
}

function isSavedEvent(value: unknown): value is SavedEvent {
  if (!isPlainRecord(value) || !isSavedKind(value.kind)) {
    return false;
  }
  if (typeof value.id !== 'string' || !value.id || typeof value.name !== 'string') {
    return false;
  }
  const name = value.name.trim();
  if (!name || name.length > EVENT_NAME_MAX_LENGTH) {
    return false;
  }
  if (value.kind === 'date') {
    return typeof value.date === 'string' && Boolean(fromIsoDay(value.date));
  }
  return typeof value.days === 'number' && Number.isInteger(value.days) && value.days >= 0 && value.days <= 2000;
}
