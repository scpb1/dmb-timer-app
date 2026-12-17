import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
} from 'date-fns';
import { ru } from 'date-fns/locale';

import { TELEGRAM_MESSAGE_LIMIT } from './limits';
import { escapeHtml } from './mention';
import { formatDays, fromIsoDay, inflectMonths, MAX_SERVICE_DAYS, parseFullDate, toIsoDay } from './progress';
import { KNOWN_EVENTS, type CatalogEvent } from './knownEvents';

export type { CatalogKind, CatalogEvent } from './knownEvents';
export { KNOWN_EVENTS };

export const EVENT_NAME_MAX_LENGTH = 80;
export { TELEGRAM_MESSAGE_LIMIT };

export interface SavedEvent {
  id: string;
  name: string;
  kind: 'dpp' | 'ddd' | 'date';
  days?: number;
  date?: string;
}

export interface EventsStorage {
  addedCatalogIds: string[];
  customEvents: SavedEvent[];
}

export interface DisplayEvent {
  id: string;
  name: string;
  date: Date;
  isPast: boolean;
  removable: boolean;
  keep: boolean;
}


const catalogByKey = new Map<string, CatalogEvent>();

for (const item of KNOWN_EVENTS) {
  for (const key of nameKeys(item.name)) {
    if (!catalogByKey.has(key)) {
      catalogByKey.set(key, item);
    }
  }
}

export function emptyEvents(): EventsStorage {
  return { addedCatalogIds: [], customEvents: [] };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeEvents(value: unknown): EventsStorage {
  if (!isPlainRecord(value)) {
    return emptyEvents();
  }
  const addedCatalogIds = value.addedCatalogIds;
  const customEvents = value.customEvents;
  if (!Array.isArray(addedCatalogIds) || !Array.isArray(customEvents)) {
    return emptyEvents();
  }
  return {
    addedCatalogIds: addedCatalogIds.filter((id): id is string => typeof id === 'string'),
    customEvents: customEvents.filter(isSavedEvent),
  };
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

const BUILTIN_EVENT_NAMES = new Set([
  'призыв',
  'дембель',
  'экватор',
  'прошла 1/4 службы',
  'прошло 3/4 службы',
  'прошла 1/3 службы',
  'прошло 2/3 службы',
  'светофор красный',
  'светофор желтый',
  'светофор зеленый',
]);

export function isBuiltinEventName(name: string): boolean {
  const key = normalizeEventName(name);
  return BUILTIN_EVENT_NAMES.has(key) || /^\d+ месяц(?:а|ев)? службы$/.test(key);
}

export function listableKnownEvents(): CatalogEvent[] {
  return KNOWN_EVENTS.filter((item) => !isBuiltinEventName(item.name));
}

export function isBetweenService(date: Date, enlistment: Date, demobilization: Date): boolean {
  const day = startOfDay(date);
  const enlist = startOfDay(enlistment);
  const demob = startOfDay(demobilization);
  return day > enlist && day < demob;
}

export function formatCatalogLine(item: CatalogEvent): string {
  const name = `<b>${escapeHtml(item.name)}</b>`;
  if (item.kind === 'dpp' && item.days !== undefined) {
    return `${name} (${escapeHtml(formatDays(item.days))} после призыва)`;
  }
  if (item.kind === 'ddd' && item.days !== undefined) {
    return `${name} (${escapeHtml(formatDays(item.days))} до дембеля)`;
  }
  if (item.kind === 'equator') {
    return `${name} (половина службы)`;
  }
  if (item.kind === 'share' && item.share !== undefined) {
    return `${name} (доля срока)`;
  }
  return name;
}

export function catalogMessages(): { parts: string[]; fitsOne: boolean; length: number } {
  const lines = listableKnownEvents().map(formatCatalogLine);
  const header = '<b>Я знаю эти события:</b>\n\n';
  const footer = '\n\nНапиши его название и я сама добавлю его.';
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
    return { kind: relative[2] as 'dpp' | 'ddd', days };
  }
  const date = parseFullDate(trimmed);
  if (!date) {
    return null;
  }
  return { kind: 'date', date: toIsoDay(date) };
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
    for (const item of defaultEvents(enlistment, demobilization)) {
      events.push({
        ...item,
        isPast: startOfDay(item.date) < today,
        removable: false,
        keep: item.id === 'def-enlistment' || item.id === 'def-demobilization',
      });
    }
    for (const id of storage.addedCatalogIds) {
      const known = KNOWN_EVENTS.find((item) => item.id === id);
      if (!known || known.kind === 'ask') {
        continue;
      }
      const date = catalogDate(known, enlistment, demobilization);
      if (!date) {
        continue;
      }
      events.push({
        id: known.id,
        name: known.name,
        date,
        isPast: startOfDay(date) < today,
        removable: true,
        keep: false,
      });
    }
  }

  for (const custom of storage.customEvents) {
    const date = savedEventDate(custom, enlistment, demobilization);
    if (!date || (enlistment && demobilization && !isBetweenService(date, enlistment, demobilization))) {
      continue;
    }
    events.push({
      id: custom.id,
      name: custom.name,
      date,
      isPast: startOfDay(date) < today,
      removable: true,
      keep: false,
    });
  }

  return events.sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name, 'ru'));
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

const eventDayCache = new Map<string, string[]>();
let eventDayCacheOn = false;

/** На время одного тика рассылки не строить одни и те же события по несколько раз. */
export function useEventDayCache(enabled: boolean): void {
  eventDayCacheOn = enabled;
  if (!enabled) {
    eventDayCache.clear();
  }
}

export function eventsOnDate(
  storage: EventsStorage,
  enlistment: Date | null,
  demobilization: Date | null,
  day: Date,
): string[] {
  const today = startOfDay(day);
  const cacheKey = eventDayCacheOn
    ? `${enlistment?.getTime() ?? ''}:${demobilization?.getTime() ?? ''}:${today.getTime()}:${storage.addedCatalogIds.join(',')}:${storage.customEvents.map((item) => item.id).join(',')}`
    : '';
  if (cacheKey) {
    const cached = eventDayCache.get(cacheKey);
    if (cached) {
      return cached;
    }
  }
  const names: string[] = [];
  const seen = new Set<string>();
  for (const event of buildDisplayEvents(storage, enlistment, demobilization, today)) {
    if (startOfDay(event.date).getTime() !== today.getTime()) {
      continue;
    }
    const key = normalizeEventName(event.name);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    names.push(event.name);
  }
  if (cacheKey) {
    eventDayCache.set(cacheKey, names);
  }
  return names;
}

export function formatEventLine(event: DisplayEvent, today: Date): string {
  const day = startOfDay(event.date).getTime();
  const now = startOfDay(today).getTime();
  let emoji = '⏳';
  if (day < now) {
    emoji = '✅';
  } else if (day === now) {
    emoji = '🏅';
  }
  const title = escapeHtml(event.name.trim() || event.name);
  const date = escapeHtml(format(event.date, 'd MMMM yyyy', { locale: ru }));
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
    const monthDate = startOfDay(addMonths(enlist, item.months));
    date = monthDate < demob ? monthDate : null;
  } else if (item.kind === 'demobMonth') {
    date = startOfDay(addMonths(demob, -1));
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

export function defaultEventNames(enlistment: Date, demobilization: Date): string[] {
  return defaultEvents(enlistment, demobilization).map((event) => event.name);
}

function defaultEvents(enlistment: Date, demobilization: Date): Array<{ id: string; name: string; date: Date }> {
  const enlist = startOfDay(enlistment);
  const demob = startOfDay(demobilization);
  const totalDays = differenceInCalendarDays(demob, enlist);
  if (totalDays < 1 || totalDays > MAX_SERVICE_DAYS) {
    return [
      { id: 'def-enlistment', name: 'Призыв', date: enlist },
      { id: 'def-demobilization', name: 'Дембель', date: demob },
    ];
  }
  const events: Array<{ id: string; name: string; date: Date }> = [
    { id: 'def-enlistment', name: 'Призыв', date: enlist },
  ];

  let monthIndex = 1;
  let monthDate = startOfDay(addMonths(enlist, monthIndex));
  while (monthDate < demob) {
    events.push({ id: `def-month-${monthIndex}`, name: monthServiceName(monthIndex), date: monthDate });
    monthIndex += 1;
    monthDate = startOfDay(addMonths(enlist, monthIndex));
  }

  for (let daysPassed = 100; daysPassed < totalDays; daysPassed += 100) {
    events.push({ id: `def-dpp-${daysPassed}`, name: `${daysPassed} дпп`, date: addDays(enlist, daysPassed) });
  }
  for (let daysLeft = 100; daysLeft < totalDays; daysLeft += 100) {
    events.push({ id: `def-ddd-${daysLeft}`, name: `${daysLeft} ддд`, date: addDays(demob, -daysLeft) });
  }

  const equatorDay = Math.floor(totalDays / 2);
  events.push({ id: 'def-equator', name: 'Экватор', date: addDays(enlist, equatorDay) });

  const quarterDays = Math.round(totalDays / 4);
  if (quarterDays > 0 && quarterDays < totalDays) {
    events.push({
      id: 'def-quarter-passed',
      name: 'Прошла 1/4 службы',
      date: addDays(enlist, quarterDays),
    });
    events.push({
      id: 'def-quarter-left',
      name: 'Прошло 3/4 службы',
      date: addDays(demob, -quarterDays),
    });
  }

  const thirdDays = Math.round(totalDays / 3);
  if (thirdDays > 0 && thirdDays < totalDays) {
    events.push({
      id: 'def-third-passed',
      name: 'Прошла 1/3 службы',
      date: addDays(enlist, thirdDays),
    });
    events.push({
      id: 'def-third-left',
      name: 'Прошло 2/3 службы',
      date: addDays(demob, -thirdDays),
    });
  }

  events.push(
    { id: 'def-traffic-3', name: 'Светофор красный', date: addDays(demob, -3) },
    { id: 'def-traffic-2', name: 'Светофор жёлтый', date: addDays(demob, -2) },
    { id: 'def-traffic-1', name: 'Светофор зелёный', date: addDays(demob, -1) },
    { id: 'def-demobilization', name: 'Дембель', date: demob },
  );

  return events.filter((event) => event.date >= enlist && event.date <= demob);
}

function monthWord(count: number): string {
  return inflectMonths(count);
}

function monthServiceName(count: number): string {
  return `${count} ${monthWord(count)} службы`;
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
  return typeof value.id === 'string' && typeof value.name === 'string';
}
