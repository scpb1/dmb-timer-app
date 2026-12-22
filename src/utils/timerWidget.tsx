import { FEATURES } from '@/constants';
import { CONFIG_KEYS } from '@/types/config';
import type { ActiveTimer, DddCountMode, ProgressBarMode } from '@/types/timer';
import { normalizeDddCountMode, normalizeProgressBarMode } from '@/types/timer';
import { getConfigs, getConfigsReadOnly } from '@/services/database';
import { getCachedTimerSettings } from '@/services/timerSettingsRepository';
import { buildDisplayEvents, formatEventDate, parseEventsStorage } from '@/utils/eventCalculations';
import { buildDisplayHolidays, formatHolidayDate, parseHolidaysStorage } from '@/utils/holidayCalculations';
import { logger } from '@/utils/logger';
import { isAndroidWidgetAvailable } from '@/utils/nativeAvailability';
import { loadTimerRecordsReadOnly } from '@/utils/timerRecords';
import {
  calculateServiceProgress,
  getCenterDisplayLabels,
  getCenterDisplayValues,
  getDotGridMetrics,
  getLinearDisplayValues,
  getPhaseCardTitle,
  getServiceStatCardPair,
  getServiceTimeBreakdowns,
  getStatCardDisplay,
  type ServiceProgress,
} from '@/utils/timerCalculations';
import {
  formatTimerUpcomingCountdown,
  timerUpcomingDisplayName,
  upcomingItemGlyph,
  type TimerUpcomingItem,
} from '@/utils/timerUpcoming';
import {
  forgetMissingCropCache,
  resolveWidgetBackgroundImage,
  sweepWidgetCrops,
} from '@/utils/widgetBackgroundCrop';
import { resolveWidgetPhotoBorderColor } from '@/utils/widgetPhotoBorder';
import {
  WIDGET_SIZE_DP,
  catalogIdForHomeWidget,
  defaultDraft,
} from '@/utils/widgetDraft';
import {
  bindWidgetInstance,
  loadWidgetInstanceStore,
  mutateWidgetInstanceStore,
  removeWidgetInstance,
} from '@/utils/widgetInstances';
import {
  designSizeForHomeWidget,
  lockedDrawSize,
  sizeForHomeWidget,
} from '@/utils/widgetShape';
import { buildCircularRingSvg, buildDotGridSvg, buildLinearBarSvg } from '@/utils/widgetGraphics';
import { buildEventGlyphSvg } from '@/utils/widgetGlyphSvg';
import {
  WIDGET_EMPTY_HOLIDAY,
  WIDGET_EMPTY_LABEL,
  WIDGET_EMPTY_PRIMARY,
  WIDGET_PHOTO_TEXT,
} from '@/utils/widgetInk';
import {
  WIDGET_PADDING,
  circularGraphicSize,
  linearWidgetMetrics,
  scaleWidgetPx,
  widgetContentScale,
} from '@/utils/widgetLayout';
import {
  nativeThemeColors,
  tryParseWidgetStudioSettings,
  resolveFrameWidgetUpcoming,
  resolveWidgetUpcomingItem,
  type NativeWidgetColors,
} from '@/utils/widgetStudio';
import {
  DEFAULT_WIDGET_HOLIDAY,
  DEFAULT_WIDGET_STATS,
  DEFAULT_WIDGET_STUDIO,
  DEFAULT_WIDGET_TIMER,
  HOME_WIDGET_NAMES,
  type WidgetDraft,
  type WidgetStudioSettings,
  type WidgetTimerKind,
} from '@/types/widgets';
import type { NativeHolidayWidgetProps } from '@/widgets/HolidayWidget';
import {
  layoutSizeToStatsLayout,
  type NativeStatsLayout,
  type NativeStatsWidgetProps,
} from '@/widgets/StatsWidget';
import type { NativeTimerWidgetProps } from '@/widgets/TimerWidget';
import { homeWidgetElement, type HomeWidgetModels } from '@/widgets/homeWidgetElement';
import { WidgetCanvas } from '@/widgets/WidgetCanvas';

export interface WidgetViewport {
  width: number;
  height: number;
}

export interface HomeWidgetContext {
  themeId: string | null;
  settings: WidgetStudioSettings;
  activeTimer: ActiveTimer | null;
  progress: ServiceProgress | null;
  events: ReturnType<typeof buildDisplayEvents>;
  holidays: ReturnType<typeof buildDisplayHolidays>;
  now: Date;
  percentDecimalPlaces: number;
  dddCountMode: DddCountMode;
  studioCorrupt?: boolean;
}

function viewportForDraft(draft: WidgetDraft, viewport?: WidgetViewport): WidgetViewport {
  if (viewport && viewport.width > 0 && viewport.height > 0) {
    return viewport;
  }
  return WIDGET_SIZE_DP[draft.size];
}

function timerMode(kind: WidgetTimerKind, mode: ProgressBarMode): ProgressBarMode {
  if (kind === 'frame') {
    return mode;
  }
  return normalizeProgressBarMode(kind, mode);
}

export function draftForWidget(
  settings: WidgetStudioSettings,
  widgetName: string,
  instanceDraft?: WidgetDraft | null,
): WidgetDraft {
  const catalogId = catalogIdForHomeWidget(widgetName) ?? 'circular';
  const size = sizeForHomeWidget(widgetName);
  if (instanceDraft) {
    return { ...instanceDraft, catalogId, size };
  }
  const pinned = settings.pinned[widgetName as keyof typeof settings.pinned];
  if (pinned) {
    return { ...pinned, catalogId, size };
  }
  return { ...defaultDraft(catalogId), size };
}

export function buildNativeTimerWidgetProps(options: {
  draft: WidgetDraft;
  kind: WidgetTimerKind;
  themeId: string | null;
  activeTimer: ActiveTimer | null;
  progress: ServiceProgress | null;
  viewport?: WidgetViewport;
  upcoming?: TimerUpcomingItem | null;
  backgroundImageUri?: string | null;
  percentDecimalPlaces?: number;
  dddCountMode?: DddCountMode;
}): NativeTimerWidgetProps {
  const { draft, kind, themeId, activeTimer, progress } = options;
  const viewport = viewportForDraft(draft, options.viewport);
  const colorId = draft.colorChoice === 'app' ? themeId : draft.colorChoice;
  const colors = nativeThemeColors(colorId);
  const onPhoto = Boolean(options.backgroundImageUri);
  const mode = timerMode(kind, draft.progressBarMode);
  const labels = activeTimer ? getCenterDisplayLabels(activeTimer.kind) : undefined;
  const centerDisplay = draft.centerDisplay ?? 'remaining';
  const decimals =
    typeof options.percentDecimalPlaces === 'number' && Number.isFinite(options.percentDecimalPlaces)
      ? Math.min(6, Math.max(0, Math.round(options.percentDecimalPlaces)))
      : 2;
  const dddCountMode = options.dddCountMode ?? 'calendar';
  const center =
    activeTimer && progress
      ? getCenterDisplayValues(mode, progress, decimals, centerDisplay, labels, { dddCountMode })
      : { primaryValue: WIDGET_EMPTY_PRIMARY, unitLabel: WIDGET_EMPTY_LABEL, secondaryValue: null };
  const linear =
    activeTimer && progress
      ? getLinearDisplayValues(mode, progress, decimals, centerDisplay, labels, { dddCountMode })
      : null;
  const segmentCount = progress?.segmentCounts[mode] ?? 12;
  const filledCount = progress?.filledSegments[mode] ?? 0;
  const primary =
    kind === 'linear' && linear
      ? linear.mode === 'percent'
        ? (linear.percentText ?? WIDGET_EMPTY_PRIMARY)
        : (linear.primaryValue ?? WIDGET_EMPTY_PRIMARY)
      : mode === 'percent'
        ? `${center.primaryValue}%`
        : center.primaryValue;
  const label =
    kind === 'linear' && linear && linear.mode !== 'percent'
      ? (linear.unitLabel ?? '')
      : center.unitLabel;
  const secondary =
    kind === 'frame' || mode === 'percent' || !center.secondaryValue
      ? null
      : `${center.secondaryValue}%`;
  const dotMetrics = progress && kind === 'dotGrid' ? getDotGridMetrics(mode, progress) : null;
  const linearMetrics = linearWidgetMetrics(viewport.width, viewport.height);
  const upcoming = kind === 'frame' && draft.frameShowHoliday ? options.upcoming ?? null : null;
  const glyph = upcoming ? upcomingItemGlyph(upcoming) : null;
  const glyphColor = onPhoto ? WIDGET_PHOTO_TEXT : colors.accent;
  const circularSide = Math.max(1, Math.min(viewport.width, viewport.height));
  const circularScale = widgetContentScale(circularSide, circularSide, WIDGET_SIZE_DP.small);
  const circularPad = scaleWidgetPx(WIDGET_PADDING.circular, circularScale);
  const circularSize = circularGraphicSize(circularSide, circularSide, circularPad);
  const graphicSvg =
    kind === 'circular'
      ? buildCircularRingSvg(segmentCount, filledCount, colors, onPhoto, circularSize)
      : kind === 'linear'
        ? buildLinearBarSvg(
            segmentCount,
            filledCount,
            colors,
            colorId,
            linearMetrics.barWidth,
            onPhoto,
            linearMetrics.barHeight,
          )
        : kind === 'dotGrid'
          ? buildDotGridSvg(
              segmentCount,
              dotMetrics?.passed ?? filledCount,
              draft.cellShape,
              colors,
              colorId,
              draft.size,
              mode,
              dotMetrics?.total,
              viewport,
              onPhoto,
            )
          : upcoming
            ? buildEventGlyphSvg(glyph, glyphColor)
            : '';

  return {
    kind,
    width: viewport.width,
    height: viewport.height,
    primary,
    primaryUsesTextFont:
      (kind === 'linear' ? linear?.primaryValueFont : center.primaryValueFont) === 'text',
    label,
    secondary,
    graphicSvg,
    upcomingName: upcoming ? timerUpcomingDisplayName(upcoming) : null,
    upcomingCountdown: upcoming ? formatTimerUpcomingCountdown(upcoming) : null,
    backgroundImageUri: options.backgroundImageUri ?? null,
    backgroundDim: draft.backgroundDim,
    layoutSize: draft.size,
    themeId: colorId,
    ...colors,
  };
}

export function buildNativeHolidayWidgetProps(options: {
  draft: WidgetDraft;
  themeId: string | null;
  upcoming: TimerUpcomingItem | null;
  now?: Date;
  viewport?: WidgetViewport;
  backgroundImageUri?: string | null;
}): NativeHolidayWidgetProps {
  const { draft, themeId, upcoming } = options;
  const viewport = viewportForDraft(draft, options.viewport);
  const layoutSize = draft.size;
  const colorId = draft.colorChoice === 'app' ? themeId : draft.colorChoice;
  const colors = nativeThemeColors(colorId);
  const now = options.now ?? new Date();
  const glyph = upcomingItemGlyph(upcoming);
  const dateLabel =
    upcoming?.kind === 'event'
      ? formatEventDate(upcoming.event.date)
      : upcoming
        ? formatHolidayDate(upcoming.holiday)
        : '';

  return {
    layoutSize,
    width: viewport.width,
    height: viewport.height,
    name: upcoming ? timerUpcomingDisplayName(upcoming) : WIDGET_EMPTY_HOLIDAY,
    daysUntil: upcoming ? (formatTimerUpcomingCountdown(upcoming, now) ?? '') : '',
    dateLabel,
    graphicSvg: upcoming
      ? buildEventGlyphSvg(
          glyph,
          options.backgroundImageUri ? WIDGET_PHOTO_TEXT : colors.accent,
        )
      : '',
    backgroundImageUri: options.backgroundImageUri ?? null,
    backgroundDim: draft.backgroundDim,
    themeId: colorId,
    ...colors,
  };
}

export function buildNativeStatsWidgetProps(
  draft: WidgetDraft,
  themeId: string | null,
  activeTimer: ActiveTimer | null,
  progress: ServiceProgress | null,
  layout: NativeStatsLayout,
  viewport?: WidgetViewport,
  backgroundImageUri?: string | null,
): NativeStatsWidgetProps {
  const size = viewportForDraft(draft, viewport);
  const colorId = draft.colorChoice === 'app' ? themeId : draft.colorChoice;
  const colors = nativeThemeColors(colorId);
  const base: NativeStatsWidgetProps = {
    layout,
    width: size.width,
    height: size.height,
    elapsedValue: WIDGET_EMPTY_PRIMARY,
    elapsedLabel: 'дней',
    remainingValue: WIDGET_EMPTY_PRIMARY,
    remainingLabel: 'дней',
    soloTitle: draft.centerDisplay === 'elapsed' ? 'прошло' : 'осталось',
    soloValue: WIDGET_EMPTY_PRIMARY,
    soloLabel: 'дней',
    elapsedDetailLines: [],
    remainingDetailLines: [],
    soloDetailLines: [],
    backgroundImageUri: backgroundImageUri ?? null,
    backgroundDim: draft.backgroundDim,
    themeId: colorId,
    ...colors,
  };
  if (!activeTimer || !progress) {
    return base;
  }
  const breakdowns = getServiceTimeBreakdowns(activeTimer.startDate, activeTimer.endDate);
  if (progress.phase !== 'active' && layout !== 'solo') {
    const phaseDisplay = getStatCardDisplay(
      progress.phase === 'before' ? breakdowns.remaining : breakdowns.passed,
      draft.statMode,
      { phase: progress.phase, kind: activeTimer.kind, progress },
    );
    return {
      ...base,
      layout: 'solo',
      soloTitle: getPhaseCardTitle(progress.phase, activeTimer.kind),
      soloValue: String(phaseDisplay.primaryValue),
      soloLabel: phaseDisplay.unitLabel,
      soloDetailLines: phaseDisplay.detailLines,
    };
  }
  const pair = getServiceStatCardPair(
    progress,
    breakdowns.passed,
    breakdowns.remaining,
    draft.statMode,
  );
  const soloSide = draft.centerDisplay === 'elapsed' ? pair.elapsed : pair.remaining;
  return {
    ...base,
    elapsedValue: String(pair.elapsed.primaryValue),
    elapsedLabel: pair.elapsed.unitLabel,
    elapsedDetailLines: pair.elapsed.detailLines,
    remainingValue: String(pair.remaining.primaryValue),
    remainingLabel: pair.remaining.unitLabel,
    remainingDetailLines: pair.remaining.detailLines,
    soloValue: String(soloSide.primaryValue),
    soloLabel: soloSide.unitLabel,
    soloDetailLines: soloSide.detailLines,
  };
}

function timerKindForName(name: string, settings: HomeWidgetContext['settings']): WidgetTimerKind {
  if (name === 'TimerFrame') {
    return 'frame';
  }
  if (name === 'TimerLinear') {
    return 'linear';
  }
  if (name === 'TimerDotGrid' || name === 'TimerDotGridSmall' || name === 'TimerDotGridTall') {
    return 'dotGrid';
  }
  if (name === 'TimerWidget') {
    return settings.timer.kind;
  }
  return 'circular';
}

async function croppedUri(draft: WidgetDraft, viewport: WidgetViewport): Promise<string | null> {
  return resolveWidgetBackgroundImage({
    uri: draft.backgroundImageUri,
    focusX: draft.backgroundFocusX,
    focusY: draft.backgroundFocusY,
    widthDp: viewport.width,
    heightDp: viewport.height,
  });
}

export function emptyWidgetColors(): NativeWidgetColors {
  return nativeThemeColors(null);
}

export function emptyTimerWidgetProps(
  kind: WidgetTimerKind,
  viewport: WidgetViewport,
  colors: NativeWidgetColors = emptyWidgetColors(),
  layoutSize?: NativeTimerWidgetProps['layoutSize'],
): NativeTimerWidgetProps {
  return {
    kind,
    width: viewport.width,
    height: viewport.height,
    primary: WIDGET_EMPTY_PRIMARY,
    label: WIDGET_EMPTY_LABEL,
    secondary: null,
    graphicSvg: '',
    layoutSize,
    themeId: null,
    ...colors,
  };
}

export function emptyHomeWidgetModels(viewport: WidgetViewport, widgetName?: string): HomeWidgetModels {
  const colors = emptyWidgetColors();
  const layoutSize = widgetName ? sizeForHomeWidget(widgetName) : 'small';
  const timer = emptyTimerWidgetProps('circular', viewport, colors, 'small');
  const holiday: NativeHolidayWidgetProps = {
    layoutSize: layoutSize === 'strip' ? 'strip' : 'small',
    width: viewport.width,
    height: viewport.height,
    name: WIDGET_EMPTY_HOLIDAY,
    daysUntil: '',
    dateLabel: '',
    graphicSvg: '',
    ...colors,
  };
  const stats: NativeStatsWidgetProps = {
    layout: layoutSizeToStatsLayout(layoutSize === 'tall' ? 'tall' : 'wide', false, viewport),
    width: viewport.width,
    height: viewport.height,
    elapsedValue: WIDGET_EMPTY_PRIMARY,
    elapsedLabel: 'дней',
    remainingValue: WIDGET_EMPTY_PRIMARY,
    remainingLabel: 'дней',
    soloTitle: 'осталось',
    soloValue: WIDGET_EMPTY_PRIMARY,
    soloLabel: 'дней',
    elapsedDetailLines: [],
    remainingDetailLines: [],
    soloDetailLines: [],
    ...colors,
  };
  return {
    timers: {
      TimerCircular: timer,
      TimerFrame: emptyTimerWidgetProps('frame', viewport, colors),
      TimerLinear: emptyTimerWidgetProps('linear', viewport, colors),
      TimerDotGrid: emptyTimerWidgetProps('dotGrid', viewport, colors, 'wide'),
      TimerDotGridSmall: emptyTimerWidgetProps('dotGrid', viewport, colors, 'small'),
      TimerDotGridTall: emptyTimerWidgetProps('dotGrid', viewport, colors, 'tall'),
    },
    holiday,
    stats,
    statsSolo: { ...stats, layout: 'solo' },
  };
}

const HOME_WIDGET_CONFIG_KEYS = [
  CONFIG_KEYS.ENLISTMENT_DATE,
  CONFIG_KEYS.DEMOBILIZATION_DATE,
  CONFIG_KEYS.CUSTOM_TIMERS_DATA,
  CONFIG_KEYS.ACTIVE_TIMER_ID,
  CONFIG_KEYS.PARTNER_NAME,
  CONFIG_KEYS.WIDGET_STUDIO_DATA,
  CONFIG_KEYS.HOLIDAYS_DATA,
  CONFIG_KEYS.EVENTS_DATA,
  CONFIG_KEYS.COLOR_THEME_ID,
  CONFIG_KEYS.PERCENT_DECIMAL_PLACES,
  CONFIG_KEYS.DDD_COUNT_MODE,
] as const;

export async function loadHomeWidgetContext(options?: { readOnly?: boolean }): Promise<HomeWidgetContext> {
  const useReadOnly = options?.readOnly === true;
  const widgetConfigs = useReadOnly
    ? await getConfigsReadOnly(HOME_WIDGET_CONFIG_KEYS)
    : await getConfigs(HOME_WIDGET_CONFIG_KEYS);
  const records = await loadTimerRecordsReadOnly(async (keys) => {
    const slice: Record<string, string | null> = {};
    for (const key of keys) {
      slice[key] = widgetConfigs[key] ?? null;
    }
    return slice;
  });
  const parsedStudio = tryParseWidgetStudioSettings(widgetConfigs[CONFIG_KEYS.WIDGET_STUDIO_DATA]);
  const studioCorrupt = parsedStudio == null;
  const settings = parsedStudio ?? {
    ...DEFAULT_WIDGET_STUDIO,
    timer: { ...DEFAULT_WIDGET_TIMER },
    holiday: { ...DEFAULT_WIDGET_HOLIDAY },
    stats: { ...DEFAULT_WIDGET_STATS },
    savedWidgets: [],
    pinned: {},
  };
  const holidaysRaw = widgetConfigs[CONFIG_KEYS.HOLIDAYS_DATA];
  const eventsRaw = widgetConfigs[CONFIG_KEYS.EVENTS_DATA];
  const themeId = widgetConfigs[CONFIG_KEYS.COLOR_THEME_ID];
  const decimalsRaw = Number(widgetConfigs[CONFIG_KEYS.PERCENT_DECIMAL_PLACES]);
  const percentDecimalPlaces =
    Number.isFinite(decimalsRaw) && decimalsRaw >= 0 && decimalsRaw <= 6 ? Math.round(decimalsRaw) : 2;
  const now = new Date();
  const serviceRange = records.activeTimer
    ? { start: records.activeTimer.startDate, end: records.activeTimer.endDate }
    : null;
  const holidays = buildDisplayHolidays(parseHolidaysStorage(holidaysRaw), now, serviceRange);
  const dddCountMode = normalizeDddCountMode(
    getCachedTimerSettings()?.dddCountMode ?? widgetConfigs[CONFIG_KEYS.DDD_COUNT_MODE],
  );
  const events = records.activeTimer
    ? buildDisplayEvents(
        records.activeTimer.startDate,
        records.activeTimer.endDate,
        parseEventsStorage(eventsRaw),
        now,
        dddCountMode,
      )
    : [];
  const progress = records.activeTimer
    ? calculateServiceProgress(records.activeTimer.startDate, records.activeTimer.endDate)
    : null;

  return {
    themeId,
    settings,
    activeTimer: records.activeTimer,
    progress,
    events,
    holidays,
    now,
    percentDecimalPlaces,
    dddCountMode,
    studioCorrupt,
  };
}

export async function buildNamedHomeWidget(
  ctx: HomeWidgetContext,
  widgetName: string,
  viewport?: WidgetViewport,
  instanceDraft?: WidgetDraft | null,
): Promise<HomeWidgetModels> {
  const draft = draftForWidget(ctx.settings, widgetName, instanceDraft);
  const size = viewportForDraft(draft, viewport);
  const statsWidget =
    widgetName === 'StatsWidget' ||
    widgetName === 'StatsWidgetTall' ||
    widgetName === 'StatsSoloWidget';
  const imageUri = await croppedUri(draft, size);
  const cardBorder = imageUri ? await resolveWidgetPhotoBorderColor(imageUri) : null;
  const models = emptyHomeWidgetModels(size);

  if (widgetName === 'HolidayWidget' || widgetName === 'HolidayWidgetStrip') {
    models.holiday = {
      ...buildNativeHolidayWidgetProps({
        draft,
        themeId: ctx.themeId,
        upcoming: resolveWidgetUpcomingItem(draft, ctx.events, ctx.holidays, ctx.now),
        now: ctx.now,
        viewport: size,
        backgroundImageUri: imageUri,
      }),
      cardBorder: cardBorder ?? undefined,
    };
    return models;
  }

  if (statsWidget) {
    const solo = widgetName === 'StatsSoloWidget';
    const stats = {
      ...buildNativeStatsWidgetProps(
        draft,
        ctx.themeId,
        ctx.activeTimer,
        ctx.progress,
        layoutSizeToStatsLayout(draft.size, solo, size),
        size,
        imageUri,
      ),
      cardBorder: cardBorder ?? undefined,
    };
    if (solo) {
      models.statsSolo = stats;
    } else {
      models.stats = stats;
    }
    return models;
  }

  const timerProps = {
    ...buildNativeTimerWidgetProps({
      draft,
      kind: timerKindForName(widgetName, ctx.settings),
      themeId: ctx.themeId,
      activeTimer: ctx.activeTimer,
      progress: ctx.progress,
      viewport: size,
      upcoming: resolveFrameWidgetUpcoming(draft, ctx.events, ctx.holidays, ctx.now),
      backgroundImageUri: imageUri,
      percentDecimalPlaces: ctx.percentDecimalPlaces,
      dddCountMode: ctx.dddCountMode,
    }),
    cardBorder: cardBorder ?? undefined,
  };
  models.timers[widgetName] = timerProps;
  return models;
}

async function ensureWidgetInstance(options: {
  widgetId: number;
  widgetName: string;
  settings: HomeWidgetContext['settings'];
  consumePending: boolean;
  isolatedWrite: boolean;
}): Promise<{ draft: WidgetDraft }> {
  return mutateWidgetInstanceStore((current) => {
    const bound = bindWidgetInstance(current, {
      widgetId: options.widgetId,
      widgetName: options.widgetName,
      consumePending: options.consumePending,
      fallback: draftForWidget(options.settings, options.widgetName),
    });
    return { store: bound.store, result: { draft: bound.draft } };
  }, { isolated: options.isolatedWrite });
}

export async function renderLockedHomeWidget(options: {
  ctx: HomeWidgetContext;
  widgetName: string;
  widgetId: number;
  cell: WidgetViewport;
  widgetAction?: string;
  readOnly?: boolean;
}): Promise<ReturnType<typeof homeWidgetElement>> {
  const design = designSizeForHomeWidget(options.widgetName);
  const cell =
    options.cell.width > 0 && options.cell.height > 0 ? options.cell : design;
  const draw = lockedDrawSize(cell, design);
  const ensured = await ensureWidgetInstance({
    widgetId: options.widgetId,
    widgetName: options.widgetName,
    settings: options.ctx.settings,
    consumePending: options.widgetAction === 'WIDGET_ADDED',
    isolatedWrite: options.readOnly === true,
  });
  const models = await buildNamedHomeWidget(options.ctx, options.widgetName, draw, ensured.draft);
  return (
    <WidgetCanvas
      cellWidth={cell.width}
      cellHeight={cell.height}
      designWidth={design.width}
      designHeight={design.height}
    >
      {homeWidgetElement(options.widgetName, models)}
    </WidgetCanvas>
  );
}

function cropKeepItem(
  draft: Pick<WidgetDraft, 'backgroundImageUri' | 'backgroundFocusX' | 'backgroundFocusY'>,
  size: { width: number; height: number },
) {
  return {
    uri: draft.backgroundImageUri,
    focusX: draft.backgroundFocusX,
    focusY: draft.backgroundFocusY,
    widthDp: size.width,
    heightDp: size.height,
  };
}

async function liveDrawSizeForWidget(
  widgetName: string,
  widgetId: number,
): Promise<{ width: number; height: number }> {
  const design = designSizeForHomeWidget(widgetName);
  if (!isAndroidWidgetAvailable()) {
    return design;
  }
  try {
    const { getWidgetInfo } =
      require('react-native-android-widget') as typeof import('react-native-android-widget');
    const widgets = await getWidgetInfo(widgetName);
    const info = widgets.find((item) => item.widgetId === widgetId);
    if (!info || info.width <= 0 || info.height <= 0) {
      return design;
    }
    return lockedDrawSize({ width: info.width, height: info.height }, design);
  } catch {
    return design;
  }
}

export async function sweepHomeWidgetCrops(readOnly = false): Promise<void> {
  const ctx = await loadHomeWidgetContext({ readOnly });
  const store = await loadWidgetInstanceStore({ readOnly });
  const instanceItems = await Promise.all(
    Object.values(store.instances).map(async (record) => {
      const design = designSizeForHomeWidget(record.widgetName);
      const live = await liveDrawSizeForWidget(record.widgetName, record.widgetId);
      const scaled = [1.25, 1.5, 1.75, 2].map((scale) => ({
        width: Math.max(1, Math.round(design.width * scale)),
        height: Math.max(1, Math.round(design.height * scale)),
      }));
      return [
        cropKeepItem(record.draft, design),
        cropKeepItem(record.draft, live),
        ...scaled.map((size) => cropKeepItem(record.draft, size)),
      ];
    }),
  );
  const items = [
    ...(ctx.studioCorrupt
      ? []
      : ctx.settings.savedWidgets.map((draft) => cropKeepItem(draft, WIDGET_SIZE_DP[draft.size]))),
    ...instanceItems.flat(),
    ...store.pending.map((item) =>
      cropKeepItem(item.draft, designSizeForHomeWidget(item.widgetName)),
    ),
  ];
  await sweepWidgetCrops(items);
  forgetMissingCropCache();
}

export async function deleteHomeWidgetInstance(widgetId: number, isolated = false): Promise<void> {
  await mutateWidgetInstanceStore(
    (store) => ({ store: removeWidgetInstance(store, widgetId), result: undefined }),
    { isolated },
  );
  try {
    await sweepHomeWidgetCrops(isolated);
  } catch (error) {
    logger.error('Не удалось убрать старые кадры виджета', error);
  }
  try {
    await refreshHomeWidgets(null, null, { readOnly: isolated });
  } catch (error) {
    logger.error('Не удалось перерисовать виджеты после очистки кадров', error);
  }
}

let refreshChain: Promise<void> = Promise.resolve();

export async function refreshHomeWidgets(
  _timer?: ActiveTimer | null,
  _progress?: ServiceProgress | null,
  options?: { readOnly?: boolean },
): Promise<void> {
  if (!FEATURES.widgets || !isAndroidWidgetAvailable()) {
    return;
  }

  const run = refreshChain.then(
    () => refreshHomeWidgetsNow(options),
    () => refreshHomeWidgetsNow(options),
  );
  refreshChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function refreshHomeWidgetsNow(options?: { readOnly?: boolean }): Promise<void> {
  try {
    const { getWidgetInfo, requestWidgetUpdateById } =
      require('react-native-android-widget') as typeof import('react-native-android-widget');
    const ctx = await loadHomeWidgetContext({ readOnly: options?.readOnly });

    for (const widgetName of HOME_WIDGET_NAMES) {
      const widgets = await getWidgetInfo(widgetName);
      for (const info of widgets) {
        await requestWidgetUpdateById({
          widgetName,
          widgetId: info.widgetId,
          renderWidget: async (widgetInfo) =>
            renderLockedHomeWidget({
              ctx,
              widgetName,
              widgetId: info.widgetId,
              cell: { width: widgetInfo.width, height: widgetInfo.height },
              widgetAction: 'WIDGET_UPDATE',
              readOnly: options?.readOnly,
            }),
        });
      }
    }
  } catch (error) {
    logger.error('Не удалось обновить виджеты', error);
  }
}

export async function updateTimerWidgets(
  timer: ActiveTimer | null,
  progress: ServiceProgress | null,
): Promise<void> {
  await refreshHomeWidgets(timer, progress);
}
