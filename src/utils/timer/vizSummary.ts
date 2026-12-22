import type { DddCountMode, ProgressBarMode, TimerCenterDisplay } from '@/types/timer';
import { inflect } from '@/utils/inflection';

import {
  demobIsToday,
  demobIsTomorrow,
  displayedRemainingDdd,
  getPhaseUnitLabel,
  type DddDisplayOptions,
} from '@/utils/timer/centerDisplay';
import { getDotGridUnitsLeft, getDotGridUnitsPassed } from '@/utils/timer/dotGrid';
import { formatProgressPercent, getServiceDisplayPercents } from '@/utils/timer/progress';
import type { ServiceProgress, TimerVizSummaryCopy } from '@/utils/timer/types';

/** Текст плашки сетки дней / ленты событий: «прошло» или «осталось». */
export function getTimerVizSummaryCopy(
  progress: ServiceProgress,
  unitMode: ProgressBarMode | undefined,
  decimalPlaces: number,
  centerDisplay: TimerCenterDisplay,
  timerKind: 'service' | 'custom' = 'service',
  options?: DddDisplayOptions,
): TimerVizSummaryCopy {
  const displayPercents = getServiceDisplayPercents(progress, decimalPlaces);
  const passedPercentLabel = `${formatProgressPercent(displayPercents.passed, decimalPlaces)}%`;
  const remainingPercentLabel = `${formatProgressPercent(displayPercents.remaining, decimalPlaces)}%`;
  const useDotGridCounts = unitMode === 'weeks' || unitMode === 'months';
  const isActive = progress.phase === 'active';
  const useRemaining = !isActive || centerDisplay === 'remaining';
  const countMode: DddCountMode = options?.dddCountMode ?? 'calendar';
  const offPhase: 'before' | 'after' = progress.phase === 'before' ? 'before' : 'after';

  const daysHero = !isActive
    ? progress.phase === 'before'
      ? progress.daysUntilStart
      : progress.daysAfterEnd
    : useRemaining
      ? displayedRemainingDdd(progress, countMode)
      : progress.daysPassed;

  const daysSuffix = !isActive
    ? ` ${getPhaseUnitLabel(daysHero, 'day', offPhase, timerKind)}`
    : useRemaining
      ? ' ддд'
      : ' дпп';

  const weeksHero = useDotGridCounts
    ? useRemaining
      ? getDotGridUnitsLeft('weeks', progress)
      : getDotGridUnitsPassed('weeks', progress)
    : !isActive
      ? progress.phase === 'before'
        ? Math.ceil(progress.daysUntilStart / 7)
        : 0
      : useRemaining
        ? progress.weeksLeft
        : progress.weeksPassed;

  const monthsHero = useDotGridCounts
    ? useRemaining
      ? getDotGridUnitsLeft('months', progress)
      : getDotGridUnitsPassed('months', progress)
    : !isActive
      ? progress.phase === 'before'
        ? progress.monthsLeft
        : progress.monthsPassed
      : useRemaining
        ? progress.monthsLeft
        : progress.monthsPassed;

  const weeksSuffix = !isActive
    ? ` ${getPhaseUnitLabel(weeksHero, 'week', offPhase, timerKind)}`
    : ` ${inflect(weeksHero, 'week')} ${useRemaining ? 'осталось' : 'прошло'}`;

  const monthsSuffix = !isActive
    ? ` ${getPhaseUnitLabel(monthsHero, 'month', offPhase, timerKind)}`
    : ` ${inflect(monthsHero, 'month')} ${useRemaining ? 'осталось' : 'прошло'}`;

  const complementaryPercent = useRemaining ? remainingPercentLabel : passedPercentLabel;

  if (unitMode === 'percent') {
    const percentValue = useRemaining ? displayPercents.remaining : displayPercents.passed;
    return {
      heroValue: formatProgressPercent(percentValue, decimalPlaces),
      heroSuffix: useRemaining ? ' осталось' : ' прошло',
      heroIncludesPercent: true,
      metaPrimary: `${daysHero}${daysSuffix}`,
    };
  }

  if (unitMode === 'days') {
    if (demobIsToday(progress, timerKind)) {
      return {
        heroValue: 'сегодня',
        heroSuffix: ' дембель',
        heroIncludesPercent: false,
        heroValueFont: 'text',
        metaPrimary: complementaryPercent,
      };
    }
    if (useRemaining && demobIsTomorrow(progress, timerKind)) {
      return {
        heroValue: 'завтра',
        heroSuffix: ' дембель',
        heroIncludesPercent: false,
        heroValueFont: 'text',
        metaPrimary: complementaryPercent,
      };
    }
    return {
      heroValue: String(daysHero),
      heroSuffix: daysSuffix,
      heroIncludesPercent: false,
      metaPrimary: complementaryPercent,
    };
  }

  if (unitMode === 'months') {
    return {
      heroValue: String(monthsHero),
      heroSuffix: monthsSuffix,
      heroIncludesPercent: false,
      metaPrimary: complementaryPercent,
    };
  }

  return {
    heroValue: String(weeksHero),
    heroSuffix: weeksSuffix,
    heroIncludesPercent: false,
    metaPrimary: complementaryPercent,
  };
}
