import { type AutoSchedule, normalizeAutoSchedule, weekdayLabel } from './chatSchedule';
import type { DigestDaysMode } from './store';
import { parseMskOffsetInput, timeZoneFromMskOffset } from './time';

export type TimerSettingsCommand =
  | { action: 'show' }
  | { action: 'digest_schedule'; schedule: AutoSchedule }
  | { action: 'events_schedule'; schedule: AutoSchedule }
  | { action: 'digest_time'; hour: number; minute: number }
  | { action: 'events_time'; hour: number; minute: number }
  | { action: 'ddd_mode'; mode: DigestDaysMode }
  | { action: 'time_zone'; timeZone: string };

const SETTINGS_SHOW = /^настройки(?:\s*⚙️?)?\s*$/iu;

const WEEKDAY_ALIASES: Array<{ iso: number; patterns: string[] }> = [
  { iso: 1, patterns: ['понедельник', 'пн'] },
  { iso: 2, patterns: ['вторник', 'вт'] },
  { iso: 3, patterns: ['среда', 'ср'] },
  { iso: 4, patterns: ['четверг', 'чт'] },
  { iso: 5, patterns: ['пятница', 'пт'] },
  { iso: 6, patterns: ['суббота', 'сб'] },
  { iso: 7, patterns: ['воскресенье', 'вс'] },
];

function normalizeInput(text: string): string {
  return text.trim().replace(/\s+/gu, ' ');
}

function stripLeadingSlash(text: string): string {
  return text.replace(/^\/+/, '').trim();
}

function commandTail(text: string, prefix: string): string | undefined {
  const lower = text.toLocaleLowerCase('ru');
  const need = prefix.toLocaleLowerCase('ru');
  if (!lower.startsWith(need)) {
    return undefined;
  }
  return text.slice(need.length).trim();
}

function parseWeekday(tail: string): number | undefined {
  const lower = tail.toLocaleLowerCase('ru');
  for (const entry of WEEKDAY_ALIASES) {
    if (entry.patterns.some((word) => lower === word || lower.startsWith(`${word} `))) {
      return entry.iso;
    }
  }
  return undefined;
}

function parseMonthDay(tail: string): number | undefined {
  const match = /^(\d{1,2})\s*число$/iu.exec(tail);
  if (!match) {
    return undefined;
  }
  const day = Number(match[1]);
  if (day < 1 || day > 31) {
    return undefined;
  }
  return day;
}

function parseScheduleTail(tail: string): AutoSchedule | null {
  const lower = tail.toLocaleLowerCase('ru');
  if (lower === 'никогда') {
    return normalizeAutoSchedule({ kind: 'never', intervalDays: 1, weekday: 1, monthDay: 1 });
  }
  const weekday = parseWeekday(lower);
  if (weekday) {
    return normalizeAutoSchedule({ kind: 'weekday', intervalDays: 1, weekday, monthDay: 1 });
  }
  const monthDay = parseMonthDay(tail);
  if (monthDay) {
    return normalizeAutoSchedule({ kind: 'month_day', intervalDays: 1, weekday: 1, monthDay });
  }
  if (/^\d+$/.test(lower)) {
    const days = Number(lower);
    if (days < 1 || days > 365) {
      return null;
    }
    return normalizeAutoSchedule({ kind: 'interval', intervalDays: days, weekday: 1, monthDay: 1 });
  }
  return null;
}

function parseClockTail(tail: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2})(?::(\d{2}))?$/.exec(tail.trim());
  if (!match) {
    return null;
  }
  const hour = Number(match[1]);
  const minute = match[2] != null ? Number(match[2]) : 0;
  if (hour > 23 || minute > 59) {
    return null;
  }
  return { hour, minute };
}

function parseDddMode(text: string): TimerSettingsCommand | null {
  const lower = text.toLocaleLowerCase('ru');
  if (lower === 'режим ддд по календарю') {
    return { action: 'ddd_mode', mode: 'calendar' };
  }
  if (lower === 'режим ддд по таймеру') {
    return { action: 'ddd_mode', mode: 'timer' };
  }
  return null;
}

export function parseTimerSettingsCommand(rawText: string): TimerSettingsCommand | null {
  const text = normalizeInput(stripLeadingSlash(rawText));
  if (!text) {
    return { action: 'show' };
  }
  if (SETTINGS_SHOW.test(text)) {
    return { action: 'show' };
  }

  const ddd = parseDddMode(text);
  if (ddd) {
    return ddd;
  }

  const digestFreq = commandTail(text, 'Частота сводки');
  if (digestFreq !== undefined) {
    const schedule = parseScheduleTail(digestFreq);
    return schedule ? { action: 'digest_schedule', schedule } : null;
  }

  const eventsFreq = commandTail(text, 'Частота поздравлений');
  if (eventsFreq !== undefined) {
    const schedule = parseScheduleTail(eventsFreq);
    return schedule ? { action: 'events_schedule', schedule } : null;
  }

  const digestTime = commandTail(text, 'Время сводки');
  if (digestTime !== undefined) {
    const clock = parseClockTail(digestTime);
    return clock ? { action: 'digest_time', ...clock } : null;
  }

  const eventsTime = commandTail(text, 'Время поздравлений');
  if (eventsTime !== undefined) {
    const clock = parseClockTail(eventsTime);
    return clock ? { action: 'events_time', ...clock } : null;
  }

  const zoneTail = commandTail(text, 'Пояс');
  if (zoneTail !== undefined) {
    if (!zoneTail) {
      return null;
    }
    const offset = parseMskOffsetInput(zoneTail);
    if (offset === null) {
      return null;
    }
    const timeZone = timeZoneFromMskOffset(offset);
    if (!timeZone) {
      return null;
    }
    return { action: 'time_zone', timeZone };
  }

  return null;
}

export function scheduleSavedPhrase(label: string, schedule: AutoSchedule): string {
  if (schedule.kind === 'never') {
    return `${label}: автоматика выключена`;
  }
  if (schedule.kind === 'weekday') {
    return `${label}: каждый ${weekdayLabel(schedule.weekday)}`;
  }
  if (schedule.kind === 'month_day') {
    return `${label}: каждое ${schedule.monthDay} число месяца`;
  }
  if (schedule.intervalDays === 1) {
    return `${label}: каждый день`;
  }
  return `${label}: каждые ${schedule.intervalDays} дней`;
}

export function isTimerSettingsShowPhrase(text: string): boolean {
  return SETTINGS_SHOW.test(normalizeInput(stripLeadingSlash(text)));
}