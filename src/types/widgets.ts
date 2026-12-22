import type { ColorThemeId } from '@/theme/tokens';
import type {
  DotGridCellShape,
  ProgressBarMode,
  StatCardMode,
  TimerCenterDisplay,
} from '@/types/timer';
import type { TimerUpcomingRef } from '@/utils/timerUpcoming';

/** Виджеты на рабочий стол: те же типы таймера, без ленты событий */
export type WidgetTimerKind = 'circular' | 'linear' | 'frame' | 'dotGrid';

export type WidgetFamily = 'timer' | 'holiday' | 'stats';

/** small 2×2, strip 4×1, wide 4×2, tall 2×4 */
export type WidgetPreviewSize = 'small' | 'strip' | 'wide' | 'tall';

export type WidgetHolidayMode = 'nearest' | 'pinned';

/** Карточка в списке виджетов */
export type WidgetCatalogId =
  | 'circular'
  | 'frame'
  | 'linear'
  | 'dotGrid'
  | 'holiday'
  | 'stats'
  | 'statsSolo';

/** Провайдер на рабочем столе Android */
export type HomeWidgetName =
  | 'TimerCircular'
  | 'TimerFrame'
  | 'TimerLinear'
  | 'TimerDotGrid'
  | 'TimerDotGridSmall'
  | 'TimerDotGridTall'
  | 'HolidayWidget'
  | 'HolidayWidgetStrip'
  | 'StatsWidget'
  | 'StatsWidgetTall'
  | 'StatsSoloWidget';

export const HOME_WIDGET_NAMES: readonly HomeWidgetName[] = [
  'TimerCircular',
  'TimerFrame',
  'TimerLinear',
  'TimerDotGrid',
  'TimerDotGridSmall',
  'TimerDotGridTall',
  'HolidayWidget',
  'HolidayWidgetStrip',
  'StatsWidget',
  'StatsWidgetTall',
  'StatsSoloWidget',
];

/** «Выбрать цвет» — тема приложения. Иначе палитра одной из тем. */
export type WidgetColorChoice = 'app' | ColorThemeId;

export interface WidgetSurfaceAppearance {
  backgroundImageUri: string | null;
  backgroundDim: number;
  backgroundFocusX: number;
  backgroundFocusY: number;
}

export interface WidgetTimerAppearance extends WidgetSurfaceAppearance {
  kind: WidgetTimerKind;
  progressBarMode: ProgressBarMode;
  percentDecimalPlaces: number;
  centerDisplay: TimerCenterDisplay;
  cellShape: DotGridCellShape;
}

export interface WidgetHolidayAppearance extends WidgetSurfaceAppearance {
  mode: WidgetHolidayMode;
  pinnedHolidayId: string | null;
}

export interface WidgetStatsAppearance extends WidgetSurfaceAppearance {
  mode: StatCardMode;
}

/** Настройка одного виджета до сохранения или постановки на стол. */
export interface WidgetDraft {
  catalogId: WidgetCatalogId;
  size: WidgetPreviewSize;
  /** Флажок «Разные размеры» был включён, когда открыли эту настройку. */
  flexibleSizes: boolean;
  progressBarMode: ProgressBarMode;
  /** Прошло / осталось для таймеров с прогресс-баром и рамки. */
  centerDisplay: TimerCenterDisplay;
  statMode: StatCardMode;
  holidayMode: WidgetHolidayMode;
  /** @deprecated Используйте widgetUpcomingPinnedRef */
  pinnedHolidayId: string | null;
  widgetUpcomingPinnedRef: TimerUpcomingRef | null;
  /** Рамка: блок события/праздника внутри обводки. */
  frameShowHoliday: boolean;
  cellShape: DotGridCellShape;
  colorChoice: WidgetColorChoice;
  backgroundImageUri: string | null;
  backgroundDim: number;
  backgroundFocusX: number;
  backgroundFocusY: number;
}

export interface SavedWidget extends WidgetDraft {
  id: string;
  name: string;
  savedAt: number;
}

export interface WidgetStudioSettings {
  family: WidgetFamily;
  timer: WidgetTimerAppearance;
  holiday: WidgetHolidayAppearance;
  stats: WidgetStatsAppearance;
  flexibleStats: boolean;
  savedWidgets: SavedWidget[];
  /** Последняя постановка на стол для каждого провайдера. */
  pinned: Partial<Record<HomeWidgetName, WidgetDraft>>;
}

export const WIDGET_TIMER_KINDS: WidgetTimerKind[] = [
  'circular',
  'linear',
  'frame',
  'dotGrid',
];

export const WIDGET_FAMILY_LABELS: Record<WidgetFamily, string> = {
  timer: 'Таймер',
  holiday: 'Событие',
  stats: 'Счётчики',
};

export const WIDGET_CATALOG_LABELS: Record<WidgetCatalogId, string> = {
  circular: 'Круговой таймер',
  frame: 'Рамка',
  linear: 'Линейный таймер',
  dotGrid: 'Сетка дней',
  holiday: 'Событие',
  stats: 'Прошло и осталось',
  statsSolo: 'Один показатель',
};

export const WIDGET_PREVIEW_SIZE_LABELS: Record<WidgetPreviewSize, string> = {
  small: '2×2',
  strip: '4×1',
  wide: '4×2',
  tall: '2×4',
};

export const WIDGET_HOLIDAY_MODE_LABELS: Record<WidgetHolidayMode, string> = {
  nearest: 'Ближайший',
  pinned: 'Закреплённый',
};

export const DEFAULT_WIDGET_TIMER: WidgetTimerAppearance = {
  kind: 'circular',
  progressBarMode: 'days',
  percentDecimalPlaces: 2,
  centerDisplay: 'remaining',
  cellShape: 'heart',
  backgroundImageUri: null,
  backgroundDim: 32,
  backgroundFocusX: 0.5,
  backgroundFocusY: 0.5,
};

export const DEFAULT_WIDGET_HOLIDAY: WidgetHolidayAppearance = {
  mode: 'nearest',
  pinnedHolidayId: null,
  backgroundImageUri: null,
  backgroundDim: 32,
  backgroundFocusX: 0.5,
  backgroundFocusY: 0.5,
};

export const DEFAULT_WIDGET_STATS: WidgetStatsAppearance = {
  mode: 'days',
  backgroundImageUri: null,
  backgroundDim: 32,
  backgroundFocusX: 0.5,
  backgroundFocusY: 0.5,
};

export const DEFAULT_WIDGET_STUDIO: WidgetStudioSettings = {
  family: 'timer',
  timer: DEFAULT_WIDGET_TIMER,
  holiday: DEFAULT_WIDGET_HOLIDAY,
  stats: DEFAULT_WIDGET_STATS,
  flexibleStats: false,
  savedWidgets: [],
  pinned: {},
};
