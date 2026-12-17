import type { StatCardMode, TimerPhase } from '@/types/timer';
import { formatCount, inflect } from '@/utils/inflection';

import { getPhaseUnitLabel } from '@/utils/timer/centerDisplay';
import { formatTimeBreakdownLines } from '@/utils/timer/time';
import type {
  ServiceProgress,
  StatCardDisplay,
  StatCardDisplayOptions,
  TimeBreakdown,
} from '@/utils/timer/types';

function statCardFromUnits(
  units: number,
  remainderDays: number,
  noun: 'week' | 'month',
): StatCardDisplay {
  return {
    primaryValue: units,
    unitLabel: inflect(units, noun),
    detailLines: remainderDays > 0 ? [formatCount(remainderDays, 'day')] : [],
  };
}

function statCardFromCalendarDays(days: number): StatCardDisplay {
  const safeDays = Math.max(0, days);
  return statCardFromUnits(Math.floor(safeDays / 7), safeDays % 7, 'week');
}

function withPhaseUnit(
  display: StatCardDisplay,
  count: number,
  noun: 'day' | 'week' | 'month',
  phase: TimerPhase | undefined,
  kind: 'service' | 'custom',
): StatCardDisplay {
  if (phase !== 'before' && phase !== 'after') {
    return display;
  }
  return {
    ...display,
    unitLabel: getPhaseUnitLabel(count, noun, phase, kind),
  };
}

function dayStatCard(breakdown: TimeBreakdown): StatCardDisplay {
  return {
    primaryValue: breakdown.days,
    unitLabel: inflect(breakdown.days, 'day'),
    detailLines: formatTimeBreakdownLines(breakdown),
  };
}

/**
 * Плашки «прошло | осталось» во время срока.
 * Недели делят календарные дни срока; месяцы — календарные месяцы от дат призыва и дембеля.
 */
export function getServiceStatCardPair(
  progress: Pick<
    ServiceProgress,
    | 'phase'
    | 'daysPassed'
    | 'daysLeft'
    | 'monthsPassed'
    | 'monthDaysPassed'
    | 'monthsLeft'
    | 'monthDaysLeft'
  >,
  passed: TimeBreakdown,
  remaining: TimeBreakdown,
  mode: StatCardMode | undefined,
): { elapsed: StatCardDisplay; remaining: StatCardDisplay } {
  const safeMode = mode ?? 'days';

  if (progress.phase === 'active' && safeMode === 'weeks') {
    return {
      elapsed: statCardFromCalendarDays(progress.daysPassed),
      remaining: statCardFromCalendarDays(progress.daysLeft),
    };
  }

  if (progress.phase === 'active' && safeMode === 'months') {
    return {
      elapsed: statCardFromUnits(progress.monthsPassed, progress.monthDaysPassed, 'month'),
      remaining: statCardFromUnits(progress.monthsLeft, progress.monthDaysLeft, 'month'),
    };
  }

  return {
    elapsed: getStatCardDisplay(passed, safeMode, { progress }),
    remaining: getStatCardDisplay(remaining, safeMode, { progress }),
  };
}

export function getStatCardDisplay(
  breakdown: TimeBreakdown,
  mode: StatCardMode | undefined,
  options?: StatCardDisplayOptions,
): StatCardDisplay {
  const safeMode = mode ?? 'days';
  const phase = options?.phase;
  const kind = options?.kind ?? 'service';

  if (safeMode === 'weeks') {
    const weeks = Math.floor(breakdown.days / 7);
    return withPhaseUnit(
      statCardFromUnits(weeks, breakdown.days % 7, 'week'),
      weeks,
      'week',
      phase,
      kind,
    );
  }

  if (safeMode === 'months') {
    const fromProgress = options?.progress
      ? phase === 'after'
        ? {
            months: options.progress.monthsPassed,
            days: options.progress.monthDaysPassed,
          }
        : {
            months: options.progress.monthsLeft,
            days: options.progress.monthDaysLeft,
          }
      : {
          months: Math.floor(breakdown.days / 30),
          days: breakdown.days % 30,
        };
    return withPhaseUnit(
      statCardFromUnits(fromProgress.months, fromProgress.days, 'month'),
      fromProgress.months,
      'month',
      phase,
      kind,
    );
  }

  return withPhaseUnit(dayStatCard(breakdown), breakdown.days, 'day', phase, kind);
}
