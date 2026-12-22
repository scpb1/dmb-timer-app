import type { DddCountMode, ProgressBarMode, TimerCenterDisplay, TimerPhase } from '@/types/timer';
import { inflect, type InflectableNoun } from '@/utils/inflection';

import { formatProgressPercent, getServiceDisplayPercents } from '@/utils/timer/progress';
import type {
  CenterDisplayLabels,
  CenterDisplayValues,
  LinearDisplayValues,
  ServiceProgress,
} from '@/utils/timer/types';

const DEFAULT_CENTER_LABELS: CenterDisplayLabels = {
  kind: 'custom',
  before: 'до старта',
  after: 'после',
};

export interface DddDisplayOptions {
  dddCountMode?: DddCountMode;
}

/** Ддд в прогресс-баре: календарные дни или полные сутки до полуночи дембеля. */
export function displayedRemainingDdd(
  progress: ServiceProgress,
  mode: DddCountMode = 'calendar',
): number {
  if (mode === 'timer' && progress.phase === 'active') {
    return progress.fullDaysLeft;
  }
  return progress.daysLeft;
}

/** Дембель на следующий календарный день. Не зависит от режима счёта. */
export function demobIsTomorrow(
  progress: ServiceProgress,
  kind: 'service' | 'custom',
): boolean {
  return kind === 'service' && progress.phase === 'active' && progress.daysLeft === 1;
}

/** Сегодня календарный день дембеля. Не зависит от режима счёта. */
export function demobIsToday(
  progress: ServiceProgress,
  kind: 'service' | 'custom',
): boolean {
  return kind === 'service' && progress.phase === 'after' && progress.daysAfterEnd === 0;
}

export function getFrameDisplayValues(
  progress: ServiceProgress,
  centerDisplay: TimerCenterDisplay,
  labels: CenterDisplayLabels = DEFAULT_CENTER_LABELS,
  options?: DddDisplayOptions,
): {
  primaryValue: string;
  unitLabel: string;
  allowCenterToggle: boolean;
  primaryValueFont?: 'display' | 'text';
} {
  const center = getCenterDisplayValues('days', progress, 0, centerDisplay, labels, options);
  return {
    primaryValue: center.primaryValue,
    unitLabel: center.unitLabel,
    allowCenterToggle: progress.phase === 'active',
    primaryValueFont: center.primaryValueFont,
  };
}

export function getCenterDisplayLabels(kind: 'service' | 'custom'): CenterDisplayLabels {
  if (kind === 'service') {
    return { kind, before: 'до призыва', after: 'после дембеля' };
  }
  return { kind, before: 'до начала', after: 'после' };
}

/** Подпись единицы времени до призыва / после дембеля (или для своего таймера). */
export function getPhaseUnitLabel(
  count: number,
  unit: InflectableNoun,
  phase: 'before' | 'after',
  kind: 'service' | 'custom',
): string {
  const word = inflect(count, unit);
  if (phase === 'before') {
    return kind === 'service' ? `${word} до призыва` : `${word} до начала`;
  }
  return kind === 'service' ? `${word} после дембеля` : `${word} после`;
}

export function getPhaseCardTitle(
  phase: TimerPhase,
  _kind: 'service' | 'custom',
): 'прошло' | 'осталось' {
  if (phase === 'before') {
    return 'осталось';
  }
  if (phase === 'after') {
    return 'прошло';
  }
  return 'осталось';
}

function boundaryCenterDisplay(
  mode: ProgressBarMode,
  phase: 'before' | 'after',
  days: number,
  weeks: number,
  months: number,
  labels: CenterDisplayLabels,
  decimalPlaces: number,
): CenterDisplayValues {
  const percent = phase === 'before' ? 0 : 100;
  const phaseLabel = phase === 'before' ? labels.before : labels.after;

  if (mode === 'weeks') {
    return {
      primaryValue: String(weeks),
      secondaryValue: null,
      unitLabel: getPhaseUnitLabel(weeks, 'week', phase, labels.kind),
    };
  }
  if (mode === 'months') {
    return {
      primaryValue: String(months),
      secondaryValue: null,
      unitLabel: getPhaseUnitLabel(months, 'month', phase, labels.kind),
    };
  }
  if (mode === 'percent') {
    return {
      primaryValue: formatProgressPercent(percent, decimalPlaces),
      secondaryValue: null,
      unitLabel: phaseLabel,
    };
  }
  return {
    primaryValue: String(days),
    secondaryValue: formatProgressPercent(percent, decimalPlaces),
    unitLabel: getPhaseUnitLabel(days, 'day', phase, labels.kind),
  };
}

/** Значения для центра кольца и подписи линейного таймера */
export function getCenterDisplayValues(
  mode: ProgressBarMode,
  progress: ServiceProgress,
  decimalPlaces: number,
  centerDisplay: TimerCenterDisplay = 'remaining',
  labels: CenterDisplayLabels = DEFAULT_CENTER_LABELS,
  options?: DddDisplayOptions,
): CenterDisplayValues {
  if (progress.phase === 'before') {
    const days = progress.daysUntilStart;
    return boundaryCenterDisplay(
      mode,
      'before',
      days,
      days > 0 ? Math.ceil(days / 7) : 0,
      progress.monthsLeft,
      labels,
      decimalPlaces,
    );
  }

  if (progress.phase === 'after') {
    if (mode === 'days' && demobIsToday(progress, labels.kind)) {
      return {
        primaryValue: 'сегодня',
        secondaryValue: formatProgressPercent(100, decimalPlaces),
        unitLabel: 'дембель',
        primaryValueFont: 'text',
      };
    }
    const days = progress.daysAfterEnd;
    return boundaryCenterDisplay(
      mode,
      'after',
      days,
      Math.floor(days / 7),
      progress.monthsPassed,
      labels,
      decimalPlaces,
    );
  }

  const useRemaining = centerDisplay === 'remaining';
  const days = useRemaining ? progress.daysLeft : progress.daysPassed;
  const weeks = useRemaining ? progress.weeksLeft : progress.weeksPassed;
  const months = useRemaining ? progress.monthsLeft : progress.monthsPassed;
  const displayPercents = getServiceDisplayPercents(progress, decimalPlaces);
  const percentValue = useRemaining ? displayPercents.remaining : displayPercents.passed;

  switch (mode) {
    case 'percent':
      return {
        primaryValue: formatProgressPercent(percentValue, decimalPlaces),
        secondaryValue: null,
        unitLabel: '',
      };
    case 'days': {
      if (useRemaining && demobIsTomorrow(progress, labels.kind)) {
        return {
          primaryValue: 'завтра',
          secondaryValue: formatProgressPercent(percentValue, decimalPlaces),
          unitLabel: 'дембель',
          primaryValueFont: 'text',
        };
      }
      const dayCount = useRemaining
        ? displayedRemainingDdd(progress, options?.dddCountMode)
        : days;
      return {
        primaryValue: String(dayCount),
        secondaryValue: formatProgressPercent(percentValue, decimalPlaces),
        unitLabel: useRemaining ? 'ддд' : 'дпп',
      };
    }
    case 'weeks':
      return {
        primaryValue: String(weeks),
        secondaryValue: null,
        unitLabel: inflect(weeks, 'week'),
      };
    case 'months':
      return {
        primaryValue: String(months),
        secondaryValue: null,
        unitLabel: inflect(months, 'month'),
      };
  }
}

export function getLinearDisplayValues(
  mode: ProgressBarMode,
  progress: ServiceProgress,
  decimalPlaces: number,
  centerDisplay: TimerCenterDisplay = 'remaining',
  labels?: CenterDisplayLabels,
  options?: DddDisplayOptions,
): LinearDisplayValues {
  const useRemaining = centerDisplay === 'remaining';

  if (mode === 'percent') {
    const displayPercents = getServiceDisplayPercents(progress, decimalPlaces);
    const percentValue = useRemaining ? displayPercents.remaining : displayPercents.passed;

    return {
      mode: 'percent',
      percentText: `${formatProgressPercent(percentValue, decimalPlaces)}%`,
    };
  }

  const center = getCenterDisplayValues(mode, progress, decimalPlaces, centerDisplay, labels, options);

  return {
    mode: 'value',
    primaryValue: center.primaryValue,
    unitLabel: center.unitLabel,
    primaryValueFont: center.primaryValueFont,
  };
}
