import { differenceInCalendarDays, differenceInMonths, startOfDay } from 'date-fns';

import type { ProgressBarMode, TimerPhase } from '@/types/timer';

import { calendarMonthParts, getTimeBreakdown, resolveTimerPhase } from '@/utils/timer/time';
import type { ServiceProgress } from '@/utils/timer/types';

function clampRatio(ratio: number): number {
  return Math.min(1, Math.max(0, ratio));
}

/** Доля срока по прошедшему времени (мс), не по календарным дням. */
function serviceElapsedProgressRatio(
  phase: TimerPhase,
  enlistmentStart: Date,
  demobilizationStart: Date,
  now: Date,
): number {
  if (phase === 'before') {
    return 0;
  }
  if (phase === 'after') {
    return 1;
  }
  const totalMs = demobilizationStart.getTime() - enlistmentStart.getTime();
  if (totalMs <= 0) {
    return 0;
  }
  const elapsedMs = Math.max(0, now.getTime() - enlistmentStart.getTime());
  return clampRatio(elapsedMs / totalMs);
}

const PROGRESS_BAR_MODES: ProgressBarMode[] = ['percent', 'days', 'weeks', 'months'];

/** Сегменты прогресс-бара: проценты и «дни» — 100 долей, недели и месяцы — только целые единицы срока. */
export function getProgressBarSegmentCount(
  mode: ProgressBarMode,
  totalDays: number,
  range?: { start: Date; end: Date },
): number {
  const days = Math.max(0, totalDays);

  switch (mode) {
    case 'percent':
    case 'days':
      return 100;
    case 'weeks':
      return Math.max(1, Math.floor(days / 7));
    case 'months':
      if (range) {
        return Math.max(
          1,
          differenceInMonths(startOfDay(range.end), startOfDay(range.start)),
        );
      }
      return Math.max(1, Math.floor(days / 30));
  }
}

/** Считает прогресс службы и количество закрашенных сегментов для каждого режима */
export function calculateServiceProgress(
  enlistmentDate: Date,
  demobilizationDate: Date,
  now: Date = new Date(),
): ServiceProgress {
  const enlistment = startOfDay(enlistmentDate);
  const demobilization = startOfDay(demobilizationDate);
  const today = startOfDay(now);
  const phase = resolveTimerPhase(enlistmentDate, demobilizationDate, now);

  const totalDays = Math.max(0, differenceInCalendarDays(demobilization, enlistment));
  const rawDaysPassed = Math.max(0, differenceInCalendarDays(today, enlistment));
  const daysUntilStart = Math.max(0, differenceInCalendarDays(enlistment, today));
  const daysAfterEnd = Math.max(0, differenceInCalendarDays(today, demobilization));
  const daysPassed = phase === 'after' ? totalDays : Math.min(rawDaysPassed, totalDays);
  const daysLeft = phase === 'after' ? 0 : Math.max(0, differenceInCalendarDays(demobilization, today));
  const fullDaysLeft = getTimeBreakdown(now, demobilization).days;
  const progressRatio = serviceElapsedProgressRatio(phase, enlistment, demobilization, now);
  const progressPercent = progressRatio * 100;

  const segmentCounts = {} as Record<ProgressBarMode, number>;
  const filledSegments = {} as Record<ProgressBarMode, number>;
  const passedMonths =
    phase === 'before'
      ? { months: 0, days: 0 }
      : phase === 'after'
        ? calendarMonthParts(demobilization, today)
        : calendarMonthParts(enlistment, today);
  const leftMonths =
    phase === 'after'
      ? { months: 0, days: 0 }
      : phase === 'before'
        ? calendarMonthParts(today, enlistment)
        : calendarMonthParts(today, demobilization);

  for (const mode of PROGRESS_BAR_MODES) {
    const count = getProgressBarSegmentCount(mode, totalDays, {
      start: enlistment,
      end: demobilization,
    });
    segmentCounts[mode] = count;
    if (phase === 'before') {
      filledSegments[mode] = 0;
    } else if (phase === 'after') {
      filledSegments[mode] = count;
    } else if (mode === 'months') {
      filledSegments[mode] = Math.min(count, passedMonths.months);
    } else {
      filledSegments[mode] = getCompletedUnits(mode, daysPassed, progressPercent, count);
    }
  }

  const weeksPassed = Math.floor(daysPassed / 7);
  const wholeWeeks = Math.floor(totalDays / 7);

  return {
    phase,
    totalDays,
    daysPassed,
    daysLeft,
    fullDaysLeft,
    daysUntilStart,
    daysAfterEnd,
    progressRatio,
    progressPercent,
    filledSegments,
    segmentCounts,
    weeksLeft: Math.max(0, wholeWeeks - weeksPassed),
    monthsLeft: leftMonths.months,
    weeksPassed,
    monthsPassed: passedMonths.months,
    monthDaysPassed: passedMonths.days,
    monthDaysLeft: leftMonths.days,
  };
}

/** Закрашен только полностью пройденный сегмент (целая единица) */
function getCompletedUnits(
  mode: ProgressBarMode,
  daysPassed: number,
  progressPercent: number,
  max: number,
): number {
  switch (mode) {
    case 'percent':
    case 'days':
      return Math.min(max, Math.floor(progressPercent));
    case 'weeks':
      return Math.min(max, Math.floor(daysPassed / 7));
    case 'months':
      return Math.min(max, Math.floor(daysPassed / 30));
  }
}

/** Усечение доли процента вниз (не математическое округление). */
export function truncatePercentValue(value: number, decimalPlaces: number): number {
  const clampedDecimals = Math.min(6, Math.max(0, decimalPlaces));
  const factor = 10 ** clampedDecimals;
  const safe = Math.max(0, value);
  return Math.floor(safe * factor + 1e-9) / factor;
}

/** Прошло / осталось для UI: осталось всегда 100 − усечённое прошло. */
export function getServiceDisplayPercents(
  progress: ServiceProgress,
  decimalPlaces: number,
): { passed: number; remaining: number } {
  if (progress.phase === 'before') {
    return { passed: 0, remaining: 100 };
  }
  if (progress.phase === 'after') {
    return { passed: 100, remaining: 0 };
  }
  const passed = truncatePercentValue(progress.progressPercent, decimalPlaces);
  return { passed, remaining: 100 - passed };
}

export function formatProgressPercent(value: number, decimalPlaces: number): string {
  const clampedDecimals = Math.min(6, Math.max(0, decimalPlaces));
  const truncated = truncatePercentValue(value, decimalPlaces);
  return truncated.toFixed(clampedDecimals);
}

/** Дробь «1/5 службы» по прогрессу (знаменатель 5) */
export function getServiceProgressFraction(progress: ServiceProgress): string {
  if (progress.phase === 'before') {
    return '0/5';
  }
  if (progress.phase === 'after') {
    return '5/5';
  }
  const numerator = Math.min(5, Math.max(0, Math.floor(progress.progressRatio * 5)));
  return `${numerator}/5`;
}
