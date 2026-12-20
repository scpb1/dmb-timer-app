import { startOfDay } from 'date-fns';

export const MOSCOW_TIME_ZONE = 'Europe/Moscow';

const DEFAULT_TIME_ZONE = MOSCOW_TIME_ZONE;

export interface TimeZoneChoice {
  id: string;
  label: string;
}

/** Пояса России. Подпись – город-ориентир и сдвиг от Москвы. */
/** Сдвиг от Москвы (часы) → IANA. Диапазон МСК-1 … МСК+9. */
export const MSK_OFFSET_TO_ZONE: Readonly<Record<number, string>> = {
  [-1]: 'Europe/Kaliningrad',
  0: 'Europe/Moscow',
  1: 'Europe/Samara',
  2: 'Asia/Yekaterinburg',
  3: 'Asia/Omsk',
  4: 'Asia/Krasnoyarsk',
  5: 'Asia/Irkutsk',
  6: 'Asia/Yakutsk',
  7: 'Asia/Vladivostok',
  8: 'Asia/Magadan',
  9: 'Asia/Kamchatka',
};

export const TIME_ZONE_CHOICES: TimeZoneChoice[] = [
  { id: 'Europe/Kaliningrad', label: 'Калининград, МСК-1' },
  { id: 'Europe/Moscow', label: 'Москва, МСК' },
  { id: 'Europe/Samara', label: 'Самара, МСК+1' },
  { id: 'Asia/Yekaterinburg', label: 'Екатеринбург, МСК+2' },
  { id: 'Asia/Omsk', label: 'Омск, МСК+3' },
  { id: 'Asia/Krasnoyarsk', label: 'Красноярск, МСК+4' },
  { id: 'Asia/Irkutsk', label: 'Иркутск, МСК+5' },
  { id: 'Asia/Yakutsk', label: 'Якутск, МСК+6' },
  { id: 'Asia/Vladivostok', label: 'Владивосток, МСК+7' },
  { id: 'Asia/Magadan', label: 'Магадан, МСК+8' },
  { id: 'Asia/Kamchatka', label: 'Камчатка, МСК+9' },
];

export const DIGEST_HOUR = 13;


interface MoscowParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function readPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const value = Number(parts.find((part) => part.type === type)?.value);
  return Number.isFinite(value) ? value : 0;
}

export function moscowParts(now: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): MoscowParts {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  let hour = readPart(parts, 'hour');
  if (hour === 24) {
    hour = 0;
  }

  return {
    year: readPart(parts, 'year'),
    month: readPart(parts, 'month'),
    day: readPart(parts, 'day'),
    hour,
    minute: readPart(parts, 'minute'),
    second: readPart(parts, 'second'),
  };
}

export function moscowDayKey(now: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): string {
  const parts = moscowParts(now, timeZone);
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

/** Календарный «сегодня» по Москве, в той же шкале, что и даты призыва. */
export function moscowCalendarToday(now: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): Date {
  const parts = moscowParts(now, timeZone);
  return startOfDay(new Date(parts.year, parts.month - 1, parts.day));
}

/** Московские дата и время как локальный Date, чтобы дни и часы совпадали с датами призыва. */
export function moscowNow(now: Date = new Date(), timeZone = DEFAULT_TIME_ZONE): Date {
  const parts = moscowParts(now, timeZone);
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

export function isKnownTimeZone(value: string): boolean {
  return TIME_ZONE_CHOICES.some((zone) => zone.id === value);
}

export function normalizeTimeZone(value: unknown): string {
  return typeof value === 'string' && isKnownTimeZone(value) ? value : MOSCOW_TIME_ZONE;
}

export function timeZoneLabel(timeZone: string): string {
  const known = TIME_ZONE_CHOICES.find((zone) => zone.id === normalizeTimeZone(timeZone));
  return known?.label ?? 'Москва, МСК';
}

export function zonedNow(timeZone: string | null | undefined, now: Date = new Date()): Date {
  return moscowNow(now, normalizeTimeZone(timeZone));
}

export function zonedToday(timeZone: string | null | undefined, now: Date = new Date()): Date {
  return moscowCalendarToday(now, normalizeTimeZone(timeZone));
}

export function mskOffsetFromTimeZone(timeZone: string): number {
  const normalized = normalizeTimeZone(timeZone);
  for (const [offset, id] of Object.entries(MSK_OFFSET_TO_ZONE)) {
    if (id === normalized) {
      return Number(offset);
    }
  }
  return 0;
}

export function mskOffsetLabel(offset: number): string {
  if (offset === 0) {
    return 'МСК';
  }
  if (offset > 0) {
    return `МСК+${offset}`;
  }
  return `МСК${offset}`;
}

export function timeZoneFromMskOffset(offset: number): string | null {
  return MSK_OFFSET_TO_ZONE[offset] ?? null;
}

/** Сдвиг от Москвы: «+3», «-1», «0», «+0». */
export function parseMskOffsetInput(text: string): number | null {
  const trimmed = text.trim();
  const match = /^([+-])?(\d{1,2})$/u.exec(trimmed);
  if (!match) {
    return null;
  }
  const magnitude = Number(match[2]);
  if (!Number.isFinite(magnitude)) {
    return null;
  }
  const offset = match[1] === '-' ? -magnitude : magnitude;
  return timeZoneFromMskOffset(offset) ? offset : null;
}
