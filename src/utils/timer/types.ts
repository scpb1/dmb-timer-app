import type { ProgressBarMode, TimerPhase } from '@/types/timer';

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
  /** Полные сутки до полуночи конца срока. В режиме «по таймеру» это и есть ддд. */
  fullDaysLeft: number;
  daysUntilStart: number;
  daysAfterEnd: number;
  progressRatio: number;
  progressPercent: number;
  filledSegments: Record<ProgressBarMode, number>;
  /** Сколько сегментов рисовать в каждом режиме для этого срока */
  segmentCounts: Record<ProgressBarMode, number>;
  weeksLeft: number;
  monthsLeft: number;
  weeksPassed: number;
  monthsPassed: number;
  /** Дни после целых календарных месяцев «прошло» */
  monthDaysPassed: number;
  /** Дни после целых календарных месяцев «осталось» */
  monthDaysLeft: number;
}

export interface CenterDisplayValues {
  primaryValue: string;
  secondaryValue: string | null;
  unitLabel: string;
  /** «завтра» пишется обычным жирным шрифтом, число — цифровым */
  primaryValueFont?: 'display' | 'text';
}

export interface CenterDisplayLabels {
  kind: 'service' | 'custom';
  before: string;
  after: string;
}

export interface StatCardDisplay {
  primaryValue: number;
  unitLabel: string;
  detailLines: string[];
}

/** Формирует содержимое плашки в зависимости от выбранного режима */
export interface StatCardDisplayOptions {
  phase?: TimerPhase;
  kind?: 'service' | 'custom';
  progress?: Pick<
    ServiceProgress,
    'monthsPassed' | 'monthDaysPassed' | 'monthsLeft' | 'monthDaysLeft'
  >;
}

export interface LinearDisplayValues {
  mode: 'percent' | 'value';
  percentText?: string;
  primaryValue?: string;
  unitLabel?: string;
  primaryValueFont?: 'display' | 'text';
}

/** Подпись под линейным прогресс-баром */
export interface DotGridMetrics {
  total: number;
  passed: number;
  remaining: number;
  columns: number;
  title: string;
}

export interface TimerVizSummaryCopy {
  heroValue: string;
  heroSuffix: string;
  heroIncludesPercent: boolean;
  heroValueFont?: 'display' | 'text';
  metaPrimary: string;
}
