import { differenceInCalendarDays, getISODay, lastDayOfMonth } from 'date-fns';

import type { DigestMode } from './store';

export type AutoScheduleKind = 'never' | 'interval' | 'weekday' | 'month_day';

export interface AutoSchedule {
  kind: AutoScheduleKind;
  intervalDays: number;
  /** ISO, понедельник = 1 */
  weekday: number;
  monthDay: number;
}

export function isAutoScheduleKind(value: string): value is AutoScheduleKind {
  return value === 'never' || value === 'interval' || value === 'weekday' || value === 'month_day';
}

const DEFAULT_SCHEDULE: AutoSchedule = { kind: 'interval', intervalDays: 1, weekday: 1, monthDay: 1 };

export function normalizeAutoSchedule(partial: Partial<AutoSchedule> & { kind: AutoScheduleKind }): AutoSchedule {
  const intervalDays = Math.min(365, Math.max(1, Math.trunc(partial.intervalDays ?? 1)));
  const weekday = Math.min(7, Math.max(1, Math.trunc(partial.weekday ?? 1)));
  const monthDay = Math.min(31, Math.max(1, Math.trunc(partial.monthDay ?? 1)));
  return {
    kind: partial.kind,
    intervalDays,
    weekday,
    monthDay,
  };
}

export function scheduleFromLegacyMode(mode: DigestMode, customDays: number): AutoSchedule {
  if (mode === 'never') {
    return { kind: 'never', intervalDays: 1, weekday: 1, monthDay: 1 };
  }
  if (mode === 'daily') {
    return { kind: 'interval', intervalDays: 1, weekday: 1, monthDay: 1 };
  }
  if (mode === 'weekly') {
    return { kind: 'interval', intervalDays: 7, weekday: 1, monthDay: 1 };
  }
  if (mode === 'monthly') {
    return { kind: 'interval', intervalDays: 30, weekday: 1, monthDay: 1 };
  }
  return {
    kind: 'interval',
    intervalDays: Math.min(365, Math.max(1, Math.trunc(customDays) || 14)),
    weekday: 1,
    monthDay: 1,
  };
}

export function autoScheduleEnabled(schedule: AutoSchedule): boolean {
  return schedule.kind !== 'never';
}

function isIntervalDue(lastOn: string | null, intervalDays: number, todayKey: string): boolean {
  if (!lastOn) {
    return true;
  }
  const today = parseDayKey(todayKey);
  const previous = parseDayKey(lastOn);
  if (!today || !previous) {
    return true;
  }
  return differenceInCalendarDays(today, previous) >= intervalDays;
}

function parseDayKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** День месяца в календаре Москвы: 31-е в коротком месяце → последний день. */
export function isMonthDayMatch(monthDay: number, today: Date): boolean {
  const last = lastDayOfMonth(today).getDate();
  const dom = today.getDate();
  if (monthDay <= last) {
    return dom === monthDay;
  }
  return dom === last;
}

export function scheduleFiresOnDay(schedule: AutoSchedule, today: Date, lastOn: string | null, todayKey: string): boolean {
  if (schedule.kind === 'never') {
    return false;
  }
  if (lastOn === todayKey) {
    return false;
  }
  switch (schedule.kind) {
    case 'interval':
      return isIntervalDue(lastOn, schedule.intervalDays, todayKey);
    case 'weekday':
      return getISODay(today) === schedule.weekday;
    case 'month_day':
      return isMonthDayMatch(schedule.monthDay, today);
    default:
      return false;
  }
}

export function normalizeClockMinute(value: unknown): number {
  const minute = typeof value === 'number' ? Math.trunc(value) : 0;
  if (!Number.isFinite(minute)) {
    return 0;
  }
  return Math.min(59, Math.max(0, minute));
}

export function clockReached(hour: number, minute: number, hourNow: number, minuteNow: number): boolean {
  if (hourNow > hour) {
    return true;
  }
  if (hourNow < hour) {
    return false;
  }
  return minuteNow >= minute;
}

const ISO_WEEKDAY_LABEL: Record<number, string> = {
  1: 'понедельник',
  2: 'вторник',
  3: 'среда',
  4: 'четверг',
  5: 'пятница',
  6: 'суббота',
  7: 'воскресенье',
};

export function weekdayLabel(isoDay: number): string {
  return ISO_WEEKDAY_LABEL[isoDay] ?? 'понедельник';
}

export function formatClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function scheduleSummaryLine(schedule: AutoSchedule): string {
  if (schedule.kind === 'never') {
    return 'никогда';
  }
  if (schedule.kind === 'interval') {
    if (schedule.intervalDays === 1) {
      return 'каждый день';
    }
    return `каждые ${schedule.intervalDays} дн.`;
  }
  if (schedule.kind === 'weekday') {
    return `каждый ${weekdayLabel(schedule.weekday)}`;
  }
  return `каждое ${schedule.monthDay} число`;
}

export function emptySchedule(): AutoSchedule {
  return { ...DEFAULT_SCHEDULE };
}