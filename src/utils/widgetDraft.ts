import {
  WIDGET_BACKGROUND_DIRECTORY,
  WIDGET_BACKGROUND_SANDBOX_DIRECTORY,
} from '@/constants/mediaDirectories';
import { isColorThemeId } from '@/theme/themes';
import type { ColorThemeId } from '@/theme/tokens';
import {
  DOT_GRID_CELL_SHAPES,
  STAT_CARD_MODE_LABELS,
  defaultProgressBarModeForTimerType,
  getProgressBarModeOptions,
  normalizeProgressBarMode,
  type ProgressBarMode,
  type StatCardMode,
  type TimerCenterDisplay,
} from '@/types/timer';
import { DEFAULT_BACKGROUND_FOCUS } from '@/types/timer';
import {
  DEFAULT_WIDGET_HOLIDAY,
  DEFAULT_WIDGET_STATS,
  DEFAULT_WIDGET_TIMER,
  HOME_WIDGET_NAMES,
  WIDGET_CATALOG_LABELS,
  type HomeWidgetName,
  type SavedWidget,
  type WidgetCatalogId,
  type WidgetColorChoice,
  type WidgetDraft,
  type WidgetFamily,
  type WidgetHolidayAppearance,
  type WidgetHolidayMode,
  type WidgetPreviewSize,
  type WidgetStatsAppearance,
  type WidgetTimerAppearance,
} from '@/types/widgets';
import {
  parseTimerUpcomingRef,
  type TimerUpcomingRef,
} from '@/utils/timerUpcoming';

/** Сетка каталога: 4 столбца, квадратные ячейки. */
export const WIDGET_LAUNCHER_GRID_COLS = 4;
export const WIDGET_GRID_CELL_GAP = 10;
/** Полоса под название под превью в каталоге (внутри ячейки сетки). */
export const WIDGET_GRID_TITLE_HEIGHT = 34;

export function widgetGridSpan(size: WidgetPreviewSize): { cols: number; rows: number } {
  switch (size) {
    case 'small':
      return { cols: 2, rows: 2 };
    case 'strip':
      return { cols: 4, rows: 1 };
    case 'wide':
      return { cols: 4, rows: 2 };
    case 'tall':
      return { cols: 2, rows: 4 };
  }
}

export function widgetLauncherCellSize(gridWidth: number): number {
  const gaps = WIDGET_GRID_CELL_GAP * (WIDGET_LAUNCHER_GRID_COLS - 1);
  return (gridWidth - gaps) / WIDGET_LAUNCHER_GRID_COLS;
}

export function previewFrameSizeFromGrid(
  size: WidgetPreviewSize,
  gridWidth: number,
): { width: number; height: number } {
  const { cols, rows } = widgetGridSpan(size);
  const cell = widgetLauncherCellSize(gridWidth);
  const gap = WIDGET_GRID_CELL_GAP;
  return {
    width: Math.round(cols * cell + (cols - 1) * gap),
    height: Math.round(rows * cell + (rows - 1) * gap),
  };
}

/** Клетки лаунчера Android: 1 ≈ 40dp, дальше +70dp. */
export const WIDGET_SIZE_DP: Record<WidgetPreviewSize, { width: number; height: number }> = {
  small: { width: 110, height: 110 },
  strip: { width: 250, height: 40 },
  wide: { width: 250, height: 110 },
  tall: { width: 110, height: 250 },
};

/** Фактический размер плитки на столе → раскладка small/strip/wide/tall. */
export function inferWidgetPreviewSize(width: number, height: number): WidgetPreviewSize {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const ratio = w / h;
  if (h <= 90 && ratio >= 2.2) {
    return 'strip';
  }
  if (ratio <= 0.67) {
    return 'tall';
  }
  if (ratio >= 1.45) {
    return 'wide';
  }
  return 'small';
}

const CATALOG_IDS: WidgetCatalogId[] = [
  'circular',
  'frame',
  'linear',
  'dotGrid',
  'holiday',
  'stats',
  'statsSolo',
];
const SIZES: WidgetPreviewSize[] = ['small', 'strip', 'wide', 'tall'];
const PROGRESS_MODES: ProgressBarMode[] = ['percent', 'days', 'weeks', 'months'];
const STAT_MODES: StatCardMode[] = ['days', 'weeks', 'months'];
const HOLIDAY_MODES: WidgetHolidayMode[] = ['nearest', 'pinned'];
const CENTER_DISPLAY: TimerCenterDisplay[] = ['remaining', 'elapsed'];

function parseWidgetUpcomingPinnedRef(
  source: Partial<WidgetDraft>,
  base: WidgetDraft,
): TimerUpcomingRef | null {
  if (typeof source.widgetUpcomingPinnedRef === 'string') {
    return parseTimerUpcomingRef(source.widgetUpcomingPinnedRef) ? source.widgetUpcomingPinnedRef : null;
  }
  if (typeof source.pinnedHolidayId === 'string' && source.pinnedHolidayId) {
    return `holiday:${source.pinnedHolidayId}`;
  }
  return base.widgetUpcomingPinnedRef;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function catalogFamily(catalogId: WidgetCatalogId): WidgetFamily {
  if (catalogId === 'holiday') {
    return 'holiday';
  }
  if (catalogId === 'stats' || catalogId === 'statsSolo') {
    return 'stats';
  }
  return 'timer';
}

export function defaultWidgetSize(catalogId: WidgetCatalogId): WidgetPreviewSize {
  if (catalogId === 'circular' || catalogId === 'frame') {
    return 'small';
  }
  if (catalogId === 'linear' || catalogId === 'holiday') {
    return 'strip';
  }
  if (catalogId === 'statsSolo') {
    return 'small';
  }
  return 'wide';
}

/** Размеры, которые можно выбрать в настройке. Один размер — кнопки не показываем. */
export function widgetSizeChoices(
  catalogId: WidgetCatalogId,
  flexibleSizes: boolean,
): WidgetPreviewSize[] {
  if (catalogId === 'dotGrid') {
    return ['wide', 'tall', 'small'];
  }
  if (catalogId === 'holiday') {
    return ['small', 'strip'];
  }
  if (catalogId === 'stats' && flexibleSizes) {
    return ['wide', 'tall'];
  }
  if (catalogId === 'statsSolo') {
    return ['small'];
  }
  return [defaultWidgetSize(catalogId)];
}

/** В каталоге ярлык «Разные размеры» и сразу открываем выбор плитки. */
export function catalogHasFlexibleSizes(catalogId: WidgetCatalogId): boolean {
  return widgetSizeChoices(catalogId, false).length > 1;
}

export function homeWidgetName(
  catalogId: WidgetCatalogId,
  size?: WidgetPreviewSize,
): HomeWidgetName {
  switch (catalogId) {
    case 'circular':
      return 'TimerCircular';
    case 'frame':
      return 'TimerFrame';
    case 'linear':
      return 'TimerLinear';
    case 'dotGrid':
      if (size === 'small') {
        return 'TimerDotGridSmall';
      }
      if (size === 'tall') {
        return 'TimerDotGridTall';
      }
      return 'TimerDotGrid';
    case 'holiday':
      return size === 'strip' ? 'HolidayWidgetStrip' : 'HolidayWidget';
    case 'stats':
      return size === 'tall' ? 'StatsWidgetTall' : 'StatsWidget';
    case 'statsSolo':
      return 'StatsSoloWidget';
  }
}

export function catalogIdForHomeWidget(name: string): WidgetCatalogId | null {
  switch (name) {
    case 'TimerCircular':
    case 'TimerWidget':
      return 'circular';
    case 'TimerFrame':
      return 'frame';
    case 'TimerLinear':
      return 'linear';
    case 'TimerDotGrid':
    case 'TimerDotGridSmall':
    case 'TimerDotGridTall':
      return 'dotGrid';
    case 'HolidayWidget':
    case 'HolidayWidgetStrip':
      return 'holiday';
    case 'StatsWidget':
    case 'StatsWidgetTall':
      return 'stats';
    case 'StatsSoloWidget':
      return 'statsSolo';
    default:
      return null;
  }
}

export function defaultDraft(catalogId: WidgetCatalogId, flexibleSizes = false): WidgetDraft {
  const progressBarMode =
    catalogId === 'frame' ||
    catalogId === 'holiday' ||
    catalogId === 'stats' ||
    catalogId === 'statsSolo'
      ? 'days'
      : defaultProgressBarModeForTimerType(catalogId);

  return {
    catalogId,
    size: defaultWidgetSize(catalogId),
    flexibleSizes,
    progressBarMode,
    centerDisplay: 'remaining',
    statMode: 'days',
    holidayMode: 'nearest',
    pinnedHolidayId: null,
    widgetUpcomingPinnedRef: null,
    frameShowHoliday: catalogId === 'frame',
    cellShape: 'heart',
    colorChoice: 'app',
    backgroundImageUri: null,
    backgroundDim: 32,
    backgroundFocusX: DEFAULT_BACKGROUND_FOCUS,
    backgroundFocusY: DEFAULT_BACKGROUND_FOCUS,
  };
}

function parseColorChoice(value: unknown): WidgetColorChoice {
  if (value === 'app' || value == null) {
    return 'app';
  }
  return typeof value === 'string' && isColorThemeId(value) ? value : 'app';
}

function clampDim(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

function decodeFileUri(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function isAppWidgetBackgroundPath(path: string): boolean {
  const inAppDocs =
    path.includes('/files/widget-background') || path.includes('/Documents/widget-background');
  const inWidgetDir =
    path.includes(`/${WIDGET_BACKGROUND_DIRECTORY}`) ||
    path.includes(`/${WIDGET_BACKGROUND_SANDBOX_DIRECTORY}`);
  return inAppDocs && inWidgetDir;
}

export function sanitizeWidgetBackgroundUri(value: unknown): string | null {
  if (typeof value !== 'string' || !value) {
    return null;
  }
  const normalized = value.startsWith('/') ? `file://${value}` : value;
  if (!normalized.startsWith('file://')) {
    return null;
  }
  const decoded = decodeFileUri(normalized);
  if (!decoded || decoded.includes('..') || normalized.includes('..')) {
    return null;
  }
  return isAppWidgetBackgroundPath(decoded) ? normalized : null;
}

function clampFocus(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_BACKGROUND_FOCUS;
  }
  return Math.min(1, Math.max(0, value));
}

export function parseWidgetDraft(raw: unknown, fallback?: WidgetDraft): WidgetDraft {
  const source = raw && typeof raw === 'object' ? (raw as Partial<WidgetDraft>) : {};
  const catalogId = pick(source.catalogId, CATALOG_IDS, fallback?.catalogId ?? 'circular');
  const base = fallback ?? defaultDraft(catalogId);
  const flexibleSizes = typeof source.flexibleSizes === 'boolean' ? source.flexibleSizes : base.flexibleSizes;
  const choices = widgetSizeChoices(catalogId, flexibleSizes);
  const size = pick(source.size, SIZES, base.size);
  const progressBarMode = pick(source.progressBarMode, PROGRESS_MODES, base.progressBarMode);

  return {
    catalogId,
    size: choices.includes(size) ? size : choices[0],
    flexibleSizes,
    progressBarMode:
      catalogId === 'frame'
        ? progressBarMode
        : catalogId === 'holiday' ||
            catalogId === 'stats' ||
            catalogId === 'statsSolo'
          ? base.progressBarMode
          : normalizeProgressBarMode(catalogId, progressBarMode),
    centerDisplay: pick(source.centerDisplay, CENTER_DISPLAY, base.centerDisplay),
    statMode: pick(source.statMode, STAT_MODES, base.statMode),
    holidayMode: pick(source.holidayMode, HOLIDAY_MODES, base.holidayMode),
    pinnedHolidayId: typeof source.pinnedHolidayId === 'string' ? source.pinnedHolidayId : null,
    widgetUpcomingPinnedRef: parseWidgetUpcomingPinnedRef(source, base),
    frameShowHoliday:
      typeof source.frameShowHoliday === 'boolean'
        ? source.frameShowHoliday
        : base.frameShowHoliday,
    cellShape: pick(source.cellShape, DOT_GRID_CELL_SHAPES, base.cellShape),
    colorChoice: parseColorChoice(source.colorChoice),
    backgroundImageUri: sanitizeWidgetBackgroundUri(source.backgroundImageUri),
    backgroundDim: clampDim(source.backgroundDim, base.backgroundDim),
    backgroundFocusX: clampFocus(source.backgroundFocusX),
    backgroundFocusY: clampFocus(source.backgroundFocusY),
  };
}

export function parseSavedWidget(raw: unknown): SavedWidget | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const source = raw as Partial<SavedWidget>;
  if (typeof source.id !== 'string' || !source.id) {
    return null;
  }
  const draft = parseWidgetDraft(source);
  return {
    ...draft,
    id: source.id,
    name:
      typeof source.name === 'string' && source.name.trim()
        ? source.name.trim()
        : WIDGET_CATALOG_LABELS[draft.catalogId],
    savedAt: typeof source.savedAt === 'number' && Number.isFinite(source.savedAt) ? source.savedAt : 0,
  };
}

export function parsePinnedMap(raw: unknown): Partial<Record<HomeWidgetName, WidgetDraft>> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const pinned: Partial<Record<HomeWidgetName, WidgetDraft>> = {};
  for (const name of HOME_WIDGET_NAMES) {
    const value = (raw as Record<string, unknown>)[name];
    if (value) {
      pinned[name] = parseWidgetDraft(value, defaultDraft(catalogIdForHomeWidget(name) ?? 'circular'));
    }
  }
  return pinned;
}

export function draftSurfaces(draft: WidgetDraft): {
  family: WidgetFamily;
  timer: WidgetTimerAppearance;
  holiday: WidgetHolidayAppearance;
  stats: WidgetStatsAppearance;
} {
  const surface = {
    backgroundImageUri: draft.backgroundImageUri,
    backgroundDim: draft.backgroundDim,
    backgroundFocusX: draft.backgroundFocusX,
    backgroundFocusY: draft.backgroundFocusY,
  };
  const timerKind =
    draft.catalogId === 'frame' ||
    draft.catalogId === 'linear' ||
    draft.catalogId === 'dotGrid' ||
    draft.catalogId === 'circular'
      ? draft.catalogId
      : 'circular';
  const progressBarMode =
    timerKind === 'frame'
      ? draft.progressBarMode
      : normalizeProgressBarMode(timerKind, draft.progressBarMode);

  return {
    family: catalogFamily(draft.catalogId),
    timer: {
      ...DEFAULT_WIDGET_TIMER,
      ...surface,
      kind: timerKind,
      progressBarMode,
      centerDisplay: draft.centerDisplay,
      cellShape: draft.cellShape,
    },
    holiday: {
      ...DEFAULT_WIDGET_HOLIDAY,
      ...surface,
      mode: draft.holidayMode,
      pinnedHolidayId: draft.pinnedHolidayId,
    },
    stats: {
      ...DEFAULT_WIDGET_STATS,
      ...surface,
      mode: draft.statMode,
    },
  };
}

export function widgetShowsCenterDisplay(catalogId: WidgetCatalogId): boolean {
  return (
    catalogId === 'circular' ||
    catalogId === 'linear' ||
    catalogId === 'frame' ||
    catalogId === 'dotGrid' ||
    catalogId === 'statsSolo'
  );
}

export function widgetUnitOptions(
  catalogId: WidgetCatalogId,
): { value: ProgressBarMode | StatCardMode; label: string }[] | null {
  if (catalogId === 'holiday') {
    return null;
  }
  if (catalogId === 'stats' || catalogId === 'statsSolo') {
    return (Object.keys(STAT_CARD_MODE_LABELS) as StatCardMode[]).map((value) => ({
      value,
      label: STAT_CARD_MODE_LABELS[value],
    }));
  }
  return getProgressBarModeOptions(catalogId === 'frame' ? 'circular' : catalogId);
}

export function isThemeColorChoice(value: WidgetColorChoice): value is ColorThemeId {
  return value !== 'app';
}
