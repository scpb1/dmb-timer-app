import { addMonths, differenceInCalendarDays, differenceInMonths, format, isValid, startOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';

export type TimerPhase = 'before' | 'active' | 'after';

export interface TimeBreakdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface ServiceProgress {
  phase: TimerPhase;
  totalDays: number;
  daysPassed: number;
  daysLeft: number;
  daysUntilStart: number;
  daysAfterEnd: number;
  progressPercent: number;
}

const ZERO_BREAKDOWN: TimeBreakdown = { days: 0, hours: 0, minutes: 0, seconds: 0 };

function dayCountForm(count: number): 'one' | 'few' | 'many' {
  const abs = Math.abs(Math.trunc(count));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 14) {
    return 'many';
  }
  if (mod10 === 1) {
    return 'one';
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return 'few';
  }
  return 'many';
}

export function inflectDays(count: number): string {
  switch (dayCountForm(count)) {
    case 'one':
      return 'день';
    case 'few':
      return 'дня';
    case 'many':
      return 'дней';
  }
}

export function formatDays(count: number): string {
  return `${count} ${inflectDays(count)}`;
}

export function inflectCount(count: number, one: string, few: string, many: string): string {
  switch (dayCountForm(count)) {
    case 'one':
      return one;
    case 'few':
      return few;
    case 'many':
      return many;
  }
}

export function inflectHours(count: number): string {
  switch (dayCountForm(count)) {
    case 'one':
      return 'час';
    case 'few':
      return 'часа';
    case 'many':
      return 'часов';
  }
}

export function inflectMinutes(count: number): string {
  switch (dayCountForm(count)) {
    case 'one':
      return 'минута';
    case 'few':
      return 'минуты';
    case 'many':
      return 'минут';
  }
}

export function inflectSeconds(count: number): string {
  switch (dayCountForm(count)) {
    case 'one':
      return 'секунда';
    case 'few':
      return 'секунды';
    case 'many':
      return 'секунд';
  }
}

export function inflectMonths(count: number): string {
  switch (dayCountForm(count)) {
    case 'one':
      return 'месяц';
    case 'few':
      return 'месяца';
    case 'many':
      return 'месяцев';
  }
}

export function inflectWeeks(count: number): string {
  return inflectCount(count, 'неделя', 'недели', 'недель');
}

/** Целые календарные месяцы и оставшиеся дни между полуночами двух дат. */
export function calendarMonthParts(from: Date, to: Date): { months: number; days: number } {
  const start = startOfDay(from);
  const end = startOfDay(to);
  if (end.getTime() <= start.getTime()) {
    return { months: 0, days: 0 };
  }
  const months = Math.max(0, differenceInMonths(end, start));
  const days = Math.max(0, differenceInCalendarDays(end, addMonths(start, months)));
  return { months, days };
}

export interface ServiceWeekMonthUnits {
  daysPassed: number;
  daysLeft: number;
  totalWeeks: number;
  passedWeeks: number;
  leftWeeks: number;
  passedWeekDays: number;
  leftWeekDays: number;
  totalMonths: number;
  fullMonthsPassed: number;
  monthsLeft: number;
  passedMonthDays: number;
  leftMonthDays: number;
  monthPartialCurrent: boolean;
}

export function calculateServiceWeekMonthUnits(
  enlistmentDate: Date,
  demobilizationDate: Date,
  now: Date = new Date(),
): ServiceWeekMonthUnits & Pick<ServiceProgress, 'phase' | 'daysUntilStart' | 'daysAfterEnd'> {
  const progress = calculateServiceProgress(enlistmentDate, demobilizationDate, now);
  const enlistment = startOfDay(enlistmentDate);
  const demobilization = startOfDay(demobilizationDate);
  const today = startOfDay(now);

  const totalWeeks = Math.max(1, Math.floor(progress.totalDays / 7));
  const totalMonths = Math.max(1, differenceInMonths(demobilization, enlistment));

  const passedParts =
    progress.phase === 'before'
      ? { months: 0, days: 0 }
      : progress.phase === 'after'
        ? calendarMonthParts(enlistment, demobilization)
        : calendarMonthParts(enlistment, today);
  const leftParts =
    progress.phase === 'after'
      ? { months: 0, days: 0 }
      : progress.phase === 'before'
        ? calendarMonthParts(today, enlistment)
        : calendarMonthParts(today, demobilization);

  const passedWeeks =
    progress.phase === 'before' ? 0 : progress.phase === 'after' ? totalWeeks : Math.floor(progress.daysPassed / 7);
  const passedWeekDays =
    progress.phase === 'before' ? 0 : progress.phase === 'after' ? progress.totalDays % 7 : progress.daysPassed % 7;
  const leftWeekDays =
    progress.phase === 'after'
      ? 0
      : progress.phase === 'before'
        ? progress.daysUntilStart % 7
        : progress.daysLeft % 7;
  const leftWeeks =
    progress.phase === 'after'
      ? 0
      : progress.phase === 'before'
        ? Math.floor(progress.daysUntilStart / 7)
        : Math.floor(progress.daysLeft / 7);

  const fullMonthsPassed = progress.phase === 'after' ? totalMonths : passedParts.months;
  const monthPartialCurrent = progress.phase === 'active' && passedParts.days > 0;

  return {
    phase: progress.phase,
    daysPassed: progress.daysPassed,
    daysLeft: progress.daysLeft,
    daysUntilStart: progress.daysUntilStart,
    daysAfterEnd: progress.daysAfterEnd,
    totalWeeks,
    passedWeeks,
    leftWeeks,
    passedWeekDays,
    leftWeekDays,
    totalMonths,
    fullMonthsPassed,
    monthsLeft: leftParts.months,
    passedMonthDays: passedParts.days,
    leftMonthDays: leftParts.days,
    monthPartialCurrent,
  };
}

export function formatWeeksAndDays(units: number, remainderDays: number): string {
  const parts = [`${units} ${inflectWeeks(units)}`];
  if (remainderDays > 0) {
    parts.push(`${remainderDays} ${inflectDays(remainderDays)}`);
  }
  return parts.join(' ');
}

export function formatMonthsAndDays(units: number, remainderDays: number): string {
  const parts = [`${units} ${inflectMonths(units)}`];
  if (remainderDays > 0) {
    parts.push(`${remainderDays} ${inflectDays(remainderDays)}`);
  }
  return parts.join(' ');
}

export function getTimeBreakdown(from: Date, to: Date): TimeBreakdown {
  const diffMs = Math.max(0, to.getTime() - from.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function serviceTimeBreakdowns(
  enlistmentDate: Date,
  demobilizationDate: Date,
  now: Date,
  phase: TimerPhase,
): { passed: TimeBreakdown; remaining: TimeBreakdown } {
  const enlistmentStart = startOfDay(enlistmentDate);
  const demobilizationStart = startOfDay(demobilizationDate);

  if (phase === 'before') {
    return { passed: ZERO_BREAKDOWN, remaining: getTimeBreakdown(now, enlistmentStart) };
  }
  if (phase === 'after') {
    return { passed: getTimeBreakdown(demobilizationStart, now), remaining: ZERO_BREAKDOWN };
  }

  return {
    passed: getTimeBreakdown(enlistmentStart, now),
    remaining: getTimeBreakdown(now, demobilizationStart),
  };
}

export function formatClockLines(breakdown: TimeBreakdown): string[] {
  return [
    `${breakdown.hours} ${inflectHours(breakdown.hours)}`,
    `${breakdown.minutes} ${inflectMinutes(breakdown.minutes)}`,
    `${breakdown.seconds} ${inflectSeconds(breakdown.seconds)}`,
  ];
}

export function passedHeading(count: number): string {
  return dayCountForm(count) === 'one' ? 'Прошёл' : 'Прошло';
}

export function remainingHeading(count: number): string {
  return dayCountForm(count) === 'one' ? 'Остался' : 'Осталось';
}

export function formatHumanDate(date: Date): string {
  return format(date, 'd MMMM yyyy', { locale: ru });
}

export function toIsoDay(date: Date): string {
  return format(startOfDay(date), 'yyyy-MM-dd');
}

/** Дольше этого срока кнопки 365 и 547 не бывают, а ручной ввод не должен раздувать события. */
export const MAX_SERVICE_DAYS = 800;

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function fromIsoDay(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }
  const match = ISO_DAY.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = startOfDay(new Date(year, month - 1, day));
  if (
    !isValid(date) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function serviceSpanDays(enlistment: Date, demobilization: Date): number {
  return differenceInCalendarDays(startOfDay(demobilization), startOfDay(enlistment));
}

export function serviceSpanAllowed(enlistment: Date, demobilization: Date): boolean {
  const days = serviceSpanDays(enlistment, demobilization);
  return days >= 1 && days <= MAX_SERVICE_DAYS;
}

export function parseFullDate(input: string): Date | null {
  const match = /^(\d{1,2})[./](\d{1,2})[./](\d{2}|\d{4})$/.exec(input.trim());
  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) {
    year += 2000;
  }

  const date = startOfDay(new Date(year, month - 1, day));
  if (
    !isValid(date) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

export function calculateServiceProgress(
  enlistmentDate: Date,
  demobilizationDate: Date,
  now: Date = new Date(),
): ServiceProgress {
  const enlistment = startOfDay(enlistmentDate);
  const demobilization = startOfDay(demobilizationDate);
  const today = startOfDay(now);
  const phase: TimerPhase =
    today < enlistment ? 'before' : today >= demobilization ? 'after' : 'active';

  const totalDays = Math.max(0, differenceInCalendarDays(demobilization, enlistment));
  const rawDaysPassed = Math.max(0, differenceInCalendarDays(today, enlistment));
  const daysUntilStart = Math.max(0, differenceInCalendarDays(enlistment, today));
  const daysAfterEnd = Math.max(0, differenceInCalendarDays(today, demobilization));
  const daysPassed = phase === 'after' ? totalDays : Math.min(rawDaysPassed, totalDays);
  const daysLeft =
    phase === 'after' ? 0 : Math.max(0, differenceInCalendarDays(demobilization, today));
  const totalMs = demobilization.getTime() - enlistment.getTime();
  const elapsedMs = Math.max(0, now.getTime() - enlistment.getTime());
  const progressRatio =
    phase === 'before'
      ? 0
      : phase === 'after'
        ? 1
        : totalMs > 0
          ? Math.min(1, Math.max(0, elapsedMs / totalMs))
          : 0;

  return {
    phase,
    totalDays,
    daysPassed,
    daysLeft,
    daysUntilStart,
    daysAfterEnd,
    progressPercent: progressRatio * 100,
  };
}
