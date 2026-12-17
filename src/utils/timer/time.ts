import { addMonths, differenceInCalendarDays, differenceInMonths, startOfDay } from 'date-fns';

import type { TimerPhase } from '@/types/timer';
import { formatCount } from '@/utils/inflection';

import type { TimeBreakdown } from '@/utils/timer/types';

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

/** Разбивает интервал времени на дни, часы, минуты и секунды */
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

export function resolveTimerPhase(
  startDate: Date,
  endDate: Date,
  now: Date = new Date(),
): TimerPhase {
  const start = startOfDay(startDate);
  const end = startOfDay(endDate);
  const today = startOfDay(now);

  if (today < start) {
    return 'before';
  }
  if (today >= end) {
    return 'after';
  }
  return 'active';
}

const ZERO_BREAKDOWN: TimeBreakdown = { days: 0, hours: 0, minutes: 0, seconds: 0 };

/** Считает прошедшее и оставшееся время от полуночи дня призыва / до полуночи дня дембеля */
export function getServiceTimeBreakdowns(
  enlistmentDate: Date,
  demobilizationDate: Date,
  now: Date = new Date(),
): { passed: TimeBreakdown; remaining: TimeBreakdown; phase: TimerPhase } {
  const enlistmentStart = startOfDay(enlistmentDate);
  const demobilizationStart = startOfDay(demobilizationDate);
  const phase = resolveTimerPhase(enlistmentDate, demobilizationDate, now);

  if (phase === 'before') {
    return {
      phase,
      passed: ZERO_BREAKDOWN,
      remaining: getTimeBreakdown(now, enlistmentStart),
    };
  }

  if (phase === 'after') {
    return {
      phase,
      passed: getTimeBreakdown(demobilizationStart, now),
      remaining: ZERO_BREAKDOWN,
    };
  }

  return {
    phase,
    passed: getTimeBreakdown(enlistmentStart, now),
    remaining: getTimeBreakdown(now, demobilizationStart),
  };
}

export function formatTimeBreakdownLines(breakdown: TimeBreakdown): string[] {
  return [
    formatCount(breakdown.hours, 'hour'),
    formatCount(breakdown.minutes, 'minute'),
    formatCount(breakdown.seconds, 'second'),
  ];
}
