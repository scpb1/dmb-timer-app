import { FEATURES } from '@/constants';
import { CONFIG_KEYS } from '@/types/config';
import type { ActiveTimer, ProgressBarMode } from '@/types/timer';
import { normalizeProgressBarMode } from '@/types/timer';
import { getConfigs, getConfigsReadOnly } from '@/services/database';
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
  getServiceStatCardPair,
  getServiceTimeBreakdowns,
  type ServiceProgress,
} from '@/utils/timerCalculations';
import {
  formatTimerUpcomingCountdown,
  timerUpcomingDisplayName,
  upcomingItemGlyph,
  type TimerUpcomingItem,
} from '@/utils/timerUpcoming';
import { resolveWidgetBackgroundImage, sweepWidgetCrops } from '@/utils/widgetBackgroundCrop';
import {
  WIDGET_SIZE_DP,
  catalogIdForHomeWidget,
  defaultDraft,
} from '@/utils/widgetDraft';
import {
  consumePendingPin,
  freezeWidgetInstance,
  instanceDraftForWidget,
  loadWidgetInstanceStore,
  removeWidgetInstance,
  saveWidgetInstanceStore,
  type WidgetInstanceStore,
} from '@/utils/widgetInstances';
import {
  designSizeForHomeWidget,
  isHomeWidgetName,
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
  scaleWidgetPx,
  widgetContentScale,
} from '@/utils/widgetLayout';
import {
  nativeThemeColors,
  parseWidgetStudioSettings,
  resolveFrameWidgetUpcoming,
  resolveWidgetUpcomingItem,
  type NativeWidgetColors,
} from '@/utils/widgetStudio';
import type { WidgetDraft, WidgetTimerKind } from '@/types/widgets';
import type { NativeHolidayWidgetProps } from '@/widgets/HolidayWidget';
import {
  layoutSizeToStatsLayout,
  type NativeStatsLayout,
  type NativeStatsWidgetProps,
} from '@/widgets/StatsWidget';
import type { NativeTimerWidgetProps } from '@/widgets/TimerWidget';
import { homeWidgetElement, type HomeWidgetModels } from '@/widgets/homeWidgetElement';
import { WidgetCanvas } from '@/widgets/WidgetCanvas';

export const HOME_TIMER_WIDGET_NAMES = [
  'TimerCircular',
  'TimerFrame',
  'TimerLinear',
  'TimerDotGrid',
  'TimerDotGridSmall',
  'TimerDotGridTall',
] as const;

export const HOME_WIDGET_UPDATE_NAMES = [
  ...HOME_TIMER_WIDGET_NAMES,
  'HolidayWidget',
  'HolidayWidgetStrip',
  'StatsWidget',
  'StatsWidgetTall',
  'StatsSoloWidget',
] as const;

export interface WidgetViewport {
  width: number;
  height: number;
}

export interface HomeWidgetContext {
  themeId: string | null;
  settings: ReturnType<typeof parseWidgetStudioSettings>;
  activeTimer: ActiveTimer | null;
  progress: ServiceProgress | null;
  events: ReturnType<typeof buildDisplayEvents>;
  holidays: ReturnType<typeof buildDisplayHolidays>;
  now: Date;
  percentDecimalPlaces: number;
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
  settings: ReturnType<typeof parseWidgetStudioSettings>,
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
  const center =
    activeTimer && progress
      ? getCenterDisplayValues(mode, progress, decimals, centerDisplay, labels)
      : { primaryValue: WIDGET_EMPTY_PRIMARY, unitLabel: WIDGET_EMPTY_LABEL, secondaryValue: null };
  const linear =
    activeTimer && progress
      ? getLinearDisplayValues(mode, progress, decimals, centerDisplay, labels)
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
  const linearScale = widgetContentScale(viewport.width, viewport.height, WIDGET_SIZE_DP.strip);
  const linearBarWidth = viewport.width - scaleWidgetPx(WIDGET_PADDING.linear, linearScale) * 2;
  const upcoming = kind === 'frame' && draft.frameShowHoliday ? options.upcoming ?? null : null;
  const glyph = upcoming ? upcomingItemGlyph(upcoming) : null;
  const glyphColor = onPhoto ? WIDGET_PHOTO_TEXT : colors.accent;
  const circularSide = Math.max(1, Math.min(viewport.width, viewport.height));
  const circularScale = widgetContentScale(circularSide, circularSide, WIDGET_SIZE_DP.small);
  const circularPad = scaleWidgetPx(WIDGET_PADDING.circular, circularScale);
  const circularSize = circularGraphicSize(circularSide, circularSide, circularPad);
  const graphicSvg =
    kind === 'circular'
      ? buildCircularRingSvg(segmentCount, filledCount, colors, colorId, onPhoto, circularSize)
      : kind === 'linear'
        ? buildLinearBarSvg(segmentCount, filledCount, colors, colorId, linearBarWidth, onPhoto)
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
            )
          : upcoming
            ? buildEventGlyphSvg(glyph, glyphColor)
            : '';

  return {
    kind,
    width: viewport.width,
    height: viewport.height,
    primary,
    label,
    secondary,
    graphicSvg,
    upcomingName: upcoming ? timerUpcomingDisplayName(upcoming) : null,
    upcomingCountdown: upcoming ? formatTimerUpcomingCountdown(upcoming) : null,
    backgroundImageUri: options.backgroundImageUri ?? null,
    backgroundDim: draft.backgroundDim,
    layoutSize: draft.size,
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
  const colors = nativeThemeColors(draft.colorChoice === 'app' ? themeId : draft.colorChoice);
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
    ...colors,
  };
  if (!activeTimer || !progress) {
    return base;
  }
  const breakdowns = getServiceTimeBreakdowns(activeTimer.startDate, activeTimer.endDate);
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
  CONFIG_KEYS.WIDGET_INSTANCE_DATA,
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
  const settings = parseWidgetStudioSettings(widgetConfigs[CONFIG_KEYS.WIDGET_STUDIO_DATA]);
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
  const events = records.activeTimer
    ? buildDisplayEvents(
        records.activeTimer.startDate,
        records.activeTimer.endDate,
        parseEventsStorage(eventsRaw),
        now,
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
  const models = emptyHomeWidgetModels(size);

  if (widgetName === 'HolidayWidget' || widgetName === 'HolidayWidgetStrip') {
    models.holiday = buildNativeHolidayWidgetProps({
      draft,
      themeId: ctx.themeId,
      upcoming: resolveWidgetUpcomingItem(draft, ctx.events, ctx.holidays, ctx.now),
      now: ctx.now,
      viewport: size,
      backgroundImageUri: imageUri,
    });
    return models;
  }

  if (statsWidget) {
    const solo = widgetName === 'StatsSoloWidget';
    const stats = buildNativeStatsWidgetProps(
      draft,
      ctx.themeId,
      ctx.activeTimer,
      ctx.progress,
      layoutSizeToStatsLayout(draft.size, solo, size),
      size,
      imageUri,
    );
    if (solo) {
      models.statsSolo = stats;
    } else {
      models.stats = stats;
    }
    return models;
  }

  const timerProps = buildNativeTimerWidgetProps({
    draft,
    kind: timerKindForName(widgetName, ctx.settings),
    themeId: ctx.themeId,
    activeTimer: ctx.activeTimer,
    progress: ctx.progress,
    viewport: size,
    upcoming: resolveFrameWidgetUpcoming(draft, ctx.events, ctx.holidays, ctx.now),
    backgroundImageUri: imageUri,
    percentDecimalPlaces: ctx.percentDecimalPlaces,
  });
  models.timers[widgetName] = timerProps;
  return models;
}

async function ensureWidgetInstance(options: {
  store: WidgetInstanceStore;
  widgetId: number;
  widgetName: string;
  settings: HomeWidgetContext['settings'];
  consumePending: boolean;
  isolatedWrite: boolean;
}): Promise<{ store: WidgetInstanceStore; draft: WidgetDraft }> {
  const existing = instanceDraftForWidget(options.store, options.widgetId);
  if (existing) {
    return { store: options.store, draft: existing };
  }

  let store = options.store;
  let draft: WidgetDraft | null = null;
  if (options.consumePending) {
    const consumed = consumePendingPin(store, options.widgetName);
    store = consumed.store;
    draft = consumed.draft;
  }
  if (!draft) {
    draft = draftForWidget(options.settings, options.widgetName);
  }
  if (!isHomeWidgetName(options.widgetName)) {
    return { store, draft };
  }
  store = freezeWidgetInstance(store, options.widgetId, options.widgetName, draft);
  try {
    await saveWidgetInstanceStore(store, { isolated: options.isolatedWrite });
  } catch (error) {
    logger.error('Не удалось сохранить снимок виджета', error);
  }
  return { store, draft };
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
  let store = await loadWidgetInstanceStore({ readOnly: options.readOnly });
  const ensured = await ensureWidgetInstance({
    store,
    widgetId: options.widgetId,
    widgetName: options.widgetName,
    settings: options.ctx.settings,
    consumePending: options.widgetAction === 'WIDGET_ADDED',
    isolatedWrite: options.readOnly === true,
  });
  store = ensured.store;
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

export async function sweepHomeWidgetCrops(readOnly = false): Promise<void> {
  const ctx = await loadHomeWidgetContext({ readOnly });
  const store = await loadWidgetInstanceStore({ readOnly });
  const items = [
    ...ctx.settings.savedWidgets.map((draft) => ({
      uri: draft.backgroundImageUri,
      focusX: draft.backgroundFocusX,
      focusY: draft.backgroundFocusY,
      widthDp: WIDGET_SIZE_DP[draft.size].width,
      heightDp: WIDGET_SIZE_DP[draft.size].height,
    })),
    ...Object.values(store.instances).map((record) => ({
      uri: record.draft.backgroundImageUri,
      focusX: record.draft.backgroundFocusX,
      focusY: record.draft.backgroundFocusY,
      widthDp: designSizeForHomeWidget(record.widgetName).width,
      heightDp: designSizeForHomeWidget(record.widgetName).height,
    })),
    ...store.pending.map((item) => ({
      uri: item.draft.backgroundImageUri,
      focusX: item.draft.backgroundFocusX,
      focusY: item.draft.backgroundFocusY,
      widthDp: designSizeForHomeWidget(item.widgetName).width,
      heightDp: designSizeForHomeWidget(item.widgetName).height,
    })),
  ];
  await sweepWidgetCrops(items);
}

export async function deleteHomeWidgetInstance(widgetId: number, isolated = false): Promise<void> {
  const store = await loadWidgetInstanceStore({ readOnly: isolated });
  await saveWidgetInstanceStore(removeWidgetInstance(store, widgetId), { isolated });
  try {
    await sweepHomeWidgetCrops(isolated);
  } catch (error) {
    logger.error('Не удалось убрать старые кадры виджета', error);
  }
}

let refreshChain: Promise<void> = Promise.resolve();

export async function refreshHomeWidgets(
  _timer?: ActiveTimer | null,
  _progress?: ServiceProgress | null,
): Promise<void> {
  if (!FEATURES.widgets || !isAndroidWidgetAvailable()) {
    return;
  }

  const run = refreshChain.then(() => refreshHomeWidgetsNow(), () => refreshHomeWidgetsNow());
  refreshChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function refreshHomeWidgetsNow(): Promise<void> {
  try {
    const { getWidgetInfo, requestWidgetUpdateById } =
      require('react-native-android-widget') as typeof import('react-native-android-widget');
    const ctx = await loadHomeWidgetContext();

    for (const widgetName of HOME_WIDGET_UPDATE_NAMES) {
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
