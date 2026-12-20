import { PixelRatio } from 'react-native';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

import { FEATURES } from '@/constants';
import { CONFIG_KEYS } from '@/types/config';
import type { ActiveTimer, ProgressBarMode } from '@/types/timer';
import { normalizeProgressBarMode } from '@/types/timer';
import { getConfig, getConfigsReadOnly } from '@/services/database';
import { coverCropPixels } from '@/utils/coverImageFrame';
import { buildDisplayEvents, formatEventDate, parseEventsStorage } from '@/utils/eventCalculations';
import { buildDisplayHolidays, formatHolidayDate, parseHolidaysStorage } from '@/utils/holidayCalculations';
import { logger } from '@/utils/logger';
import { isAndroidWidgetAvailable } from '@/utils/nativeAvailability';
import { loadTimerRecords, loadTimerRecordsReadOnly } from '@/utils/timerRecords';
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
import { normalizeWidgetImageUri, resolveWidgetBackgroundImage } from '@/utils/widgetBackgroundCrop';
import {
  inferWidgetPreviewSize,
  WIDGET_SIZE_DP,
  catalogIdForHomeWidget,
  defaultDraft,
} from '@/utils/widgetDraft';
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
  widgetImageDp,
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

export const HOME_TIMER_WIDGET_NAMES = [
  'TimerCircular',
  'TimerFrame',
  'TimerLinear',
  'TimerDotGrid',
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
}

function viewportForDraft(draft: WidgetDraft, viewport?: WidgetViewport): WidgetViewport {
  if (viewport && viewport.width > 0 && viewport.height > 0) {
    return viewport;
  }
  return WIDGET_SIZE_DP[draft.size];
}

function layoutSizeForViewport(draft: WidgetDraft, viewport: WidgetViewport) {
  const design = WIDGET_SIZE_DP[draft.size];
  if (
    Math.abs(viewport.width - design.width) <= 12 &&
    Math.abs(viewport.height - design.height) <= 12
  ) {
    return draft.size;
  }
  return inferWidgetPreviewSize(viewport.width, viewport.height);
}

function timerMode(kind: WidgetTimerKind, mode: ProgressBarMode): ProgressBarMode {
  if (kind === 'frame') {
    return mode;
  }
  return normalizeProgressBarMode(kind, mode);
}

function draftForWidget(
  settings: ReturnType<typeof parseWidgetStudioSettings>,
  widgetName: string,
): WidgetDraft {
  const catalogId = catalogIdForHomeWidget(widgetName) ?? 'circular';
  if (widgetName !== 'TimerWidget') {
    const pinned = settings.pinned[widgetName as keyof typeof settings.pinned];
    if (pinned) {
      return pinned;
    }
  }
  if (widgetName === 'TimerWidget') {
    const kind = settings.timer.kind;
    return {
      ...defaultDraft(kind),
      progressBarMode: settings.timer.progressBarMode,
      centerDisplay: settings.timer.centerDisplay,
      cellShape: settings.timer.cellShape,
      backgroundImageUri: settings.timer.backgroundImageUri,
      backgroundDim: settings.timer.backgroundDim,
      backgroundFocusX: settings.timer.backgroundFocusX,
      backgroundFocusY: settings.timer.backgroundFocusY,
    };
  }
  if (catalogId === 'holiday') {
    return {
      ...defaultDraft('holiday'),
      size: widgetName === 'HolidayWidgetStrip' ? 'strip' : 'small',
      holidayMode: settings.holiday.mode,
      pinnedHolidayId: settings.holiday.pinnedHolidayId,
      backgroundImageUri: settings.holiday.backgroundImageUri,
      backgroundDim: settings.holiday.backgroundDim,
      backgroundFocusX: settings.holiday.backgroundFocusX,
      backgroundFocusY: settings.holiday.backgroundFocusY,
    };
  }
  if (catalogId === 'stats' || catalogId === 'statsSolo') {
    return {
      ...defaultDraft(catalogId),
      size: widgetName === 'StatsWidgetTall' ? 'tall' : defaultDraft(catalogId).size,
      statMode: settings.stats.mode,
      backgroundImageUri: settings.stats.backgroundImageUri,
      backgroundDim: settings.stats.backgroundDim,
      backgroundFocusX: settings.stats.backgroundFocusX,
      backgroundFocusY: settings.stats.backgroundFocusY,
    };
  }
  if (settings.timer.kind === catalogId) {
    return {
      ...defaultDraft(catalogId),
      progressBarMode: settings.timer.progressBarMode,
      centerDisplay: settings.timer.centerDisplay,
      cellShape: settings.timer.cellShape,
      backgroundImageUri: settings.timer.backgroundImageUri,
      backgroundDim: settings.timer.backgroundDim,
      backgroundFocusX: settings.timer.backgroundFocusX,
      backgroundFocusY: settings.timer.backgroundFocusY,
    };
  }
  return defaultDraft(catalogId);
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
}): NativeTimerWidgetProps {
  const { draft, kind, themeId, activeTimer, progress } = options;
  const rawViewport = viewportForDraft(draft, options.viewport);
  const viewport =
    kind === 'dotGrid' && inferWidgetPreviewSize(rawViewport.width, rawViewport.height) === 'small'
      ? {
          width: Math.max(1, Math.min(rawViewport.width, rawViewport.height)),
          height: Math.max(1, Math.min(rawViewport.width, rawViewport.height)),
        }
      : rawViewport;
  const colorId = draft.colorChoice === 'app' ? themeId : draft.colorChoice;
  const colors = nativeThemeColors(colorId);
  const onPhoto = Boolean(options.backgroundImageUri ?? draft.backgroundImageUri);
  const mode = timerMode(kind, draft.progressBarMode);
  const labels = activeTimer ? getCenterDisplayLabels(activeTimer.kind) : undefined;
  const centerDisplay = draft.centerDisplay ?? 'remaining';
  const decimals = 2;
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
              inferWidgetPreviewSize(viewport.width, viewport.height),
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
    backgroundImageUri: options.backgroundImageUri ?? draft.backgroundImageUri,
    backgroundDim: draft.backgroundDim,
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
  const layoutSize = layoutSizeForViewport(draft, viewport);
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
          options.backgroundImageUri ?? draft.backgroundImageUri ? WIDGET_PHOTO_TEXT : colors.accent,
        )
      : '',
    backgroundImageUri: options.backgroundImageUri ?? draft.backgroundImageUri,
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
    backgroundImageUri: backgroundImageUri ?? draft.backgroundImageUri,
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
  if (name === 'TimerDotGrid') {
    return 'dotGrid';
  }
  if (name === 'TimerWidget') {
    return settings.timer.kind;
  }
  return 'circular';
}

function cropViewportForWidget(widgetName: string, viewport: WidgetViewport): WidgetViewport {
  const squareDotGrid =
    widgetName === 'TimerDotGrid' &&
    inferWidgetPreviewSize(viewport.width, viewport.height) === 'small';
  if (
    widgetName !== 'TimerCircular' &&
    widgetName !== 'TimerWidget' &&
    widgetName !== 'TimerFrame' &&
    !squareDotGrid
  ) {
    return viewport;
  }
  const side = Math.max(1, Math.min(viewport.width, viewport.height));
  return { width: side, height: side };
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

/** Cover-кадр фона: ImageWidget сам растягивает весь файл, без обрезки. */
async function cropCoverWidgetBackground(
  draft: WidgetDraft,
  viewport: WidgetViewport,
): Promise<string | null> {
  const uri = normalizeWidgetImageUri(draft.backgroundImageUri);
  if (!uri) {
    return null;
  }
  if (!uri.startsWith('file://')) {
    return croppedUri(draft, viewport);
  }

  try {
    const source = await manipulateAsync(uri, [], { format: SaveFormat.JPEG });
    if (source.width < 2 || source.height < 2) {
      return croppedUri(draft, viewport);
    }
    const pixelRatio = Math.min(3, Math.max(1, PixelRatio.get()));
    const imageDp = widgetImageDp(viewport.width, viewport.height);
    const container = {
      width: Math.max(1, Math.round(imageDp.width * pixelRatio)),
      height: Math.max(1, Math.round(imageDp.height * pixelRatio)),
    };
    const crop = coverCropPixels(
      { width: source.width, height: source.height },
      container,
      draft.backgroundFocusX,
      draft.backgroundFocusY,
    );
    const cropped = await manipulateAsync(
      uri,
      [
        {
          crop: {
            originX: crop.originX,
            originY: crop.originY,
            width: Math.min(crop.width, source.width - crop.originX),
            height: Math.min(crop.height, source.height - crop.originY),
          },
        },
        { resize: { width: container.width, height: container.height } },
      ],
      { compress: 0.85, format: SaveFormat.JPEG },
    );
    return normalizeWidgetImageUri(cropped.uri);
  } catch (error) {
    logger.error('Не удалось кадрировать фон виджета', error);
    return croppedUri(draft, viewport);
  }
}

export function emptyWidgetColors(): NativeWidgetColors {
  return nativeThemeColors(null);
}

export function emptyTimerWidgetProps(
  kind: WidgetTimerKind,
  viewport: WidgetViewport,
  colors: NativeWidgetColors = emptyWidgetColors(),
): NativeTimerWidgetProps {
  return {
    kind,
    width: viewport.width,
    height: viewport.height,
    primary: WIDGET_EMPTY_PRIMARY,
    label: WIDGET_EMPTY_LABEL,
    secondary: null,
    graphicSvg: '',
    ...colors,
  };
}

export function emptyHomeWidgetModels(viewport: WidgetViewport): HomeWidgetModels {
  const colors = emptyWidgetColors();
  const timer = emptyTimerWidgetProps('circular', viewport, colors);
  const holiday: NativeHolidayWidgetProps = {
    layoutSize: inferWidgetPreviewSize(viewport.width, viewport.height),
    width: viewport.width,
    height: viewport.height,
    name: WIDGET_EMPTY_HOLIDAY,
    daysUntil: '',
    dateLabel: '',
    graphicSvg: '',
    ...colors,
  };
  const stats: NativeStatsWidgetProps = {
    layout: layoutSizeToStatsLayout('wide', false, viewport),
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
      TimerDotGrid: emptyTimerWidgetProps('dotGrid', viewport, colors),
    },
    holiday,
    stats,
    statsSolo: { ...stats, layout: 'solo' },
  };
}

export async function loadHomeWidgetContext(options?: { readOnly?: boolean }): Promise<HomeWidgetContext> {
  const useReadOnly = options?.readOnly === true;
  const records = useReadOnly
    ? await loadTimerRecordsReadOnly(getConfigsReadOnly)
    : await loadTimerRecords();
  const widgetConfigKeys = [
    CONFIG_KEYS.WIDGET_STUDIO_DATA,
    CONFIG_KEYS.HOLIDAYS_DATA,
    CONFIG_KEYS.EVENTS_DATA,
    CONFIG_KEYS.COLOR_THEME_ID,
  ] as const;
  const widgetConfigs = useReadOnly
    ? await getConfigsReadOnly(widgetConfigKeys)
    : {
        [CONFIG_KEYS.WIDGET_STUDIO_DATA]: await getConfig(CONFIG_KEYS.WIDGET_STUDIO_DATA),
        [CONFIG_KEYS.HOLIDAYS_DATA]: await getConfig(CONFIG_KEYS.HOLIDAYS_DATA),
        [CONFIG_KEYS.EVENTS_DATA]: await getConfig(CONFIG_KEYS.EVENTS_DATA),
        [CONFIG_KEYS.COLOR_THEME_ID]: await getConfig(CONFIG_KEYS.COLOR_THEME_ID),
      };
  const settings = parseWidgetStudioSettings(widgetConfigs[CONFIG_KEYS.WIDGET_STUDIO_DATA]);
  const holidaysRaw = widgetConfigs[CONFIG_KEYS.HOLIDAYS_DATA];
  const eventsRaw = widgetConfigs[CONFIG_KEYS.EVENTS_DATA];
  const themeId = widgetConfigs[CONFIG_KEYS.COLOR_THEME_ID];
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
  };
}

export async function buildNamedHomeWidget(
  ctx: HomeWidgetContext,
  widgetName: string,
  viewport?: WidgetViewport,
): Promise<HomeWidgetModels> {
  const draft = draftForWidget(ctx.settings, widgetName);
  const size = viewportForDraft(draft, viewport);
  const drawSize = widgetName === 'TimerDotGrid' ? cropViewportForWidget(widgetName, size) : size;
  const cropSize = cropViewportForWidget(widgetName, size);
  const statsWidget =
    widgetName === 'StatsWidget' ||
    widgetName === 'StatsWidgetTall' ||
    widgetName === 'StatsSoloWidget';
  const imageUri =
    widgetName === 'TimerLinear' || statsWidget
      ? await cropCoverWidgetBackground(draft, cropSize)
      : await croppedUri(draft, cropSize);
  const models = emptyHomeWidgetModels(drawSize);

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
    viewport: drawSize,
    upcoming: resolveFrameWidgetUpcoming(draft, ctx.events, ctx.holidays, ctx.now),
    backgroundImageUri: imageUri,
  });
  models.timers[widgetName] = timerProps;
  models.timers.TimerCircular = timerProps;
  return models;
}

export async function loadHomeWidgetModels(
  options?: { readOnly?: boolean; viewport?: WidgetViewport; widgetName?: string },
): Promise<HomeWidgetModels> {
  const ctx = await loadHomeWidgetContext({ readOnly: options?.readOnly });
  if (options?.widgetName) {
    return buildNamedHomeWidget(ctx, options.widgetName, options.viewport);
  }

  const models: HomeWidgetModels = {
    timers: {},
    holiday: await buildNamedHomeWidget(ctx, 'HolidayWidget').then((item) => item.holiday),
    stats: await buildNamedHomeWidget(ctx, 'StatsWidget').then((item) => item.stats),
    statsSolo: await buildNamedHomeWidget(ctx, 'StatsSoloWidget').then((item) => item.statsSolo),
  };

  for (const name of HOME_TIMER_WIDGET_NAMES) {
    const built = await buildNamedHomeWidget(ctx, name);
    models.timers[name] = built.timers[name];
  }
  return models;
}

export async function refreshHomeWidgets(
  _timer?: ActiveTimer | null,
  _progress?: ServiceProgress | null,
): Promise<void> {
  if (!FEATURES.widgets || !isAndroidWidgetAvailable()) {
    return;
  }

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
          renderWidget: async (widgetInfo) => {
            const models = await buildNamedHomeWidget(ctx, widgetName, {
              width: widgetInfo.width,
              height: widgetInfo.height,
            });
            return homeWidgetElement(widgetName, models);
          },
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
