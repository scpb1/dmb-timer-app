import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { FEATURES } from '@/constants';
import { CONFIG_KEYS } from '@/types/config';
import type { ActiveTimer, DotGridCellShape, ProgressBarMode } from '@/types/timer';
import { normalizeProgressBarMode } from '@/types/timer';
import { getConfig, getConfigsReadOnly } from '@/services/database';
import { buildDisplayEvents, parseEventsStorage } from '@/utils/eventCalculations';
import { buildDisplayHolidays, parseHolidaysStorage } from '@/utils/holidayCalculations';
import { progressEmptyColor } from '@/components/timer/progressSegmentColors';
import { withAlpha } from '@/utils/color';
import { getColorTheme } from '@/theme/themes';
import { logger } from '@/utils/logger';
import { isAndroidWidgetAvailable } from '@/utils/nativeAvailability';
import { loadTimerRecords, loadTimerRecordsReadOnly } from '@/utils/timerRecords';
import {
  calculateServiceProgress,
  fitWidgetDotGridLayout,
  getCenterDisplayLabels,
  getCenterDisplayValues,
  getDotGridMetrics,
  getLinearDisplayValues,
  getServiceStatCardPair,
  getServiceTimeBreakdowns,
  type ServiceProgress,
} from '@/utils/timerCalculations';
import { typography } from '@/theme/typography';
import {
  formatTimerUpcomingCountdown,
  timerUpcomingDisplayName,
} from '@/utils/timerUpcoming';
import {
  nativeThemeColors,
  parseWidgetStudioSettings,
  resolveWidgetUpcomingItem,
  type NativeWidgetColors,
} from '@/utils/widgetStudio';
import type { WidgetDraft, WidgetPreviewSize, WidgetTimerKind } from '@/types/widgets';
import {
  WIDGET_SIZE_DP,
  catalogIdForHomeWidget,
  defaultDraft,
} from '@/utils/widgetDraft';
import type { NativeHolidayWidgetProps } from '@/widgets/HolidayWidget';
import {
  layoutSizeToStatsLayout,
  type NativeStatsLayout,
  type NativeStatsWidgetProps,
} from '@/widgets/StatsWidget';
import type { NativeTimerWidgetProps } from '@/widgets/TimerWidget';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function describeSegmentPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngleDeg: number,
  endAngleDeg: number,
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const startRad = toRad(startAngleDeg);
  const endRad = toRad(endAngleDeg);
  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;
  const ix1 = cx + innerRadius * Math.cos(startRad);
  const iy1 = cy + innerRadius * Math.sin(startRad);
  const ox1 = cx + outerRadius * Math.cos(startRad);
  const oy1 = cy + outerRadius * Math.sin(startRad);
  const ox2 = cx + outerRadius * Math.cos(endRad);
  const oy2 = cy + outerRadius * Math.sin(endRad);
  const ix2 = cx + innerRadius * Math.cos(endRad);
  const iy2 = cy + innerRadius * Math.sin(endRad);

  return [
    `M ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    `L ${ox1.toFixed(2)} ${oy1.toFixed(2)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${ox2.toFixed(2)} ${oy2.toFixed(2)}`,
    `L ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function capSegments(segmentCount: number, filledCount: number, max: number) {
  const count = Math.min(max, Math.max(1, segmentCount));
  const filled = Math.min(
    count,
    Math.round((filledCount / Math.max(1, segmentCount)) * count),
  );
  return { count, filled };
}

export function buildCircularTimerSvg(
  segmentCount: number,
  filledCount: number,
  colors: NativeWidgetColors,
  primary: string,
  label: string,
  secondary: string | null,
  themeId?: string | null,
): string {
  const { count, filled } = capSegments(segmentCount, filledCount, 36);
  const size = 200;
  const center = size / 2;
  const outerRadius = center - 6;
  const innerRadius = outerRadius - 22;
  const angleStep = 360 / count;
  const gapAngle = Math.min(1.4, angleStep * 0.22);
  const segmentSpan = angleStep - gapAngle;

  const colorTheme = getColorTheme(themeId ?? null);
  const empty = progressEmptyColor(
    colors.overlayMuted,
    colors.muted,
    colorTheme.scheme,
    false,
  );
  const paths = Array.from({ length: count }, (_, index) => {
    const segmentCenter = index * angleStep + angleStep / 2;
    const startAngle = segmentCenter - segmentSpan / 2;
    const endAngle = segmentCenter + segmentSpan / 2;
    const d = describeSegmentPath(center, center, innerRadius, outerRadius, startAngle, endAngle);
    const fill = index < filled ? colors.accent : empty;
    return `<path d="${d}" fill="${fill}"/>`;
  }).join('');

  const secondaryText = secondary
    ? `<text x="${center}" y="78" text-anchor="middle" font-family="${typography.fontFamily.sans}" font-size="12" fill="${colors.muted}">${escapeXml(secondary)}</text>`
    : '';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    paths,
    secondaryText,
    `<text x="${center}" y="118" text-anchor="middle" font-family="${typography.fontFamily.display}" font-size="36" fill="${colors.text}">${escapeXml(primary)}</text>`,
    `<text x="${center}" y="140" text-anchor="middle" font-family="${typography.fontFamily.sans}" font-size="13" fill="${colors.muted}">${escapeXml(label)}</text>`,
    '</svg>',
  ].join('');
}

export function buildLinearBarSvg(
  segmentCount: number,
  filledCount: number,
  colors: NativeWidgetColors,
  themeId?: string | null,
  barWidth = 320,
): string {
  const { count, filled } = capSegments(segmentCount, filledCount, 48);
  const width = Math.max(120, Math.round(barWidth));
  const height = 24;
  const gap = count > 1 ? 1.5 : 0;
  const segmentWidth = (width - gap * (count - 1)) / count;

  const colorTheme = getColorTheme(themeId ?? null);
  const empty = progressEmptyColor(
    colors.overlayMuted,
    colors.muted,
    colorTheme.scheme,
    false,
  );
  const rects = Array.from({ length: count }, (_, index) => {
    const x = index * (segmentWidth + gap);
    const fill = index < filled ? colors.accent : empty;
    return `<rect x="${x.toFixed(2)}" y="0" width="${segmentWidth.toFixed(2)}" height="${height}" fill="${fill}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rects}</svg>`;
}

function heartPath(cx: number, cy: number, size: number): string {
  const s = size / 24;
  const x = cx - size / 2;
  const y = cy - size / 2;
  return [
    `M ${x + 12 * s} ${y + 21 * s}`,
    `C ${x + 3 * s} ${y + 14 * s} ${x + 1 * s} ${y + 8 * s} ${x + 6 * s} ${y + 4.5 * s}`,
    `C ${x + 9 * s} ${y + 2.5 * s} ${x + 12 * s} ${y + 4 * s} ${x + 12 * s} ${y + 7 * s}`,
    `C ${x + 12 * s} ${y + 4 * s} ${x + 15 * s} ${y + 2.5 * s} ${x + 18 * s} ${y + 4.5 * s}`,
    `C ${x + 23 * s} ${y + 8 * s} ${x + 21 * s} ${y + 14 * s} ${x + 12 * s} ${y + 21 * s}`,
    'Z',
  ].join(' ');
}

export function buildDotGridSvg(
  segmentCount: number,
  filledCount: number,
  cellShape: DotGridCellShape,
  colors: NativeWidgetColors,
  _themeId?: string | null,
  layoutSize: WidgetPreviewSize = 'wide',
  mode: ProgressBarMode = 'days',
  totalUnits?: number,
): string {
  const total = totalUnits ?? segmentCount;
  const { count, filled } = capSegments(total, filledCount, 120);
  const emptyStroke = withAlpha(colors.muted, 0.45);
  const frame = WIDGET_SIZE_DP[layoutSize];
  const innerWidth = Math.max(80, frame.width - 24);
  const innerHeight = Math.max(60, frame.height - 24);
  const { columns, cellSize: cell, gap } = fitWidgetDotGridLayout(
    innerWidth,
    innerHeight,
    count,
    mode,
  );
  const width = columns * cell + Math.max(0, columns - 1) * gap;
  const rows = Math.ceil(count / columns);
  const height = rows * cell + Math.max(0, rows - 1) * gap;

  const cells = Array.from({ length: count }, (_, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const cx = col * (cell + gap) + cell / 2;
    const cy = row * (cell + gap) + cell / 2;
    const isFilled = index < filled;
    const isFinal = index === count - 1;

    if (cellShape === 'heart') {
      if (isFilled) {
        return `<path d="${heartPath(cx, cy, cell)}" fill="${colors.accent}"/>`;
      }
      const stroke = isFinal ? colors.accent : emptyStroke;
      return `<path d="${heartPath(cx, cy, cell)}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
    }

    if (isFilled) {
      return `<circle cx="${cx}" cy="${cy}" r="${cell / 2 - 0.5}" fill="${colors.accent}"/>`;
    }
    const stroke = isFinal ? colors.accent : emptyStroke;
    return `<circle cx="${cx}" cy="${cy}" r="${cell / 2 - 0.5}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${cells}</svg>`;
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
      backgroundImageUri: settings.timer.backgroundImageUri,
      backgroundDim: settings.timer.backgroundDim,
      backgroundFocusX: settings.timer.backgroundFocusX,
      backgroundFocusY: settings.timer.backgroundFocusY,
    };
  }
  if (catalogId === 'holiday') {
    return {
      ...defaultDraft('holiday'),
      holidayMode: settings.holiday.mode,
      pinnedHolidayId: settings.holiday.pinnedHolidayId,
      backgroundImageUri: settings.holiday.backgroundImageUri,
      backgroundDim: settings.holiday.backgroundDim,
      backgroundFocusX: settings.holiday.backgroundFocusX,
      backgroundFocusY: settings.holiday.backgroundFocusY,
    };
  }
  if (catalogId === 'stats') {
    return {
      ...defaultDraft('stats'),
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
      backgroundImageUri: settings.timer.backgroundImageUri,
      backgroundDim: settings.timer.backgroundDim,
      backgroundFocusX: settings.timer.backgroundFocusX,
      backgroundFocusY: settings.timer.backgroundFocusY,
    };
  }
  return defaultDraft(catalogId);
}

function timerMode(kind: WidgetTimerKind, mode: ProgressBarMode): ProgressBarMode {
  if (kind === 'frame') {
    return mode;
  }
  return normalizeProgressBarMode(kind, mode);
}

function buildTimerProps(
  draft: WidgetDraft,
  kind: WidgetTimerKind,
  themeId: string | null,
  activeTimer: ActiveTimer | null,
  progress: ServiceProgress | null,
): NativeTimerWidgetProps {
  const colorId = draft.colorChoice === 'app' ? themeId : draft.colorChoice;
  const colors = nativeThemeColors(colorId);
  const mode = timerMode(kind, draft.progressBarMode);
  const labels = activeTimer ? getCenterDisplayLabels(activeTimer.kind) : undefined;
  const centerDisplay = draft.centerDisplay ?? 'remaining';
  const center =
    activeTimer && progress
      ? getCenterDisplayValues(mode, progress, 2, centerDisplay, labels)
      : { primaryValue: 'вЂ”', unitLabel: 'РЅРµС‚ РґР°С‚', secondaryValue: null };
  const linear =
    activeTimer && progress
      ? getLinearDisplayValues(mode, progress, 2, centerDisplay, labels)
      : null;
  const segmentCount = progress?.segmentCounts[mode] ?? 12;
  const filledCount = progress?.filledSegments[mode] ?? 0;
  const primary =
    kind === 'linear' && linear
      ? linear.mode === 'percent'
        ? (linear.percentText ?? 'вЂ”')
        : (linear.primaryValue ?? 'вЂ”')
      : mode === 'percent'
        ? `${center.primaryValue}%`
        : center.primaryValue;
  const label =
    kind === 'linear' && linear && linear.mode !== 'percent'
      ? (linear.unitLabel ?? '')
      : center.unitLabel;
  const secondary = mode === 'percent' || !center.secondaryValue ? null : `${center.secondaryValue}%`;
  const dotMetrics =
    progress && kind === 'dotGrid'
      ? getDotGridMetrics(mode, progress)
      : null;
  const linearBarWidth = WIDGET_SIZE_DP[draft.size].width - 32;
  const graphicSvg =
    kind === 'circular'
      ? buildCircularTimerSvg(segmentCount, filledCount, colors, primary, label, secondary, colorId)
      : kind === 'linear'
        ? buildLinearBarSvg(segmentCount, filledCount, colors, colorId, linearBarWidth)
        : kind === 'dotGrid'
          ? buildDotGridSvg(
              segmentCount,
              dotMetrics?.passed ?? filledCount,
              'heart',
              colors,
              colorId,
              draft.size,
              mode,
              dotMetrics?.total,
            )
          : '';

  return {
    kind,
    primary,
    label,
    secondary,
    graphicSvg,
    backgroundImageUri: draft.backgroundImageUri,
    backgroundDim: draft.backgroundDim,
    ...colors,
  };
}

export async function loadHomeWidgetModels(options?: { readOnly?: boolean }) {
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
  const studioRaw = widgetConfigs[CONFIG_KEYS.WIDGET_STUDIO_DATA];
  const holidaysRaw = widgetConfigs[CONFIG_KEYS.HOLIDAYS_DATA];
  const eventsRaw = widgetConfigs[CONFIG_KEYS.EVENTS_DATA];
  const themeId = widgetConfigs[CONFIG_KEYS.COLOR_THEME_ID];
  const settings = parseWidgetStudioSettings(studioRaw);
  const progress = records.activeTimer
    ? calculateServiceProgress(records.activeTimer.startDate, records.activeTimer.endDate)
    : null;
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

  const timers: Record<string, NativeTimerWidgetProps> = {};
  for (const name of ['TimerCircular', 'TimerFrame', 'TimerLinear', 'TimerDotGrid', 'TimerWidget'] as const) {
    const draft = draftForWidget(settings, name);
    const kind: WidgetTimerKind =
      name === 'TimerWidget'
        ? settings.timer.kind
        : name === 'TimerFrame'
          ? 'frame'
          : name === 'TimerLinear'
            ? 'linear'
            : name === 'TimerDotGrid'
              ? 'dotGrid'
              : 'circular';
    timers[name] = buildTimerProps(draft, kind, themeId, records.activeTimer, progress);
  }

  const holidayDraft = draftForWidget(settings, 'HolidayWidget');
  const holidayColors = nativeThemeColors(
    holidayDraft.colorChoice === 'app' ? themeId : holidayDraft.colorChoice,
  );
  const upcomingItem = resolveWidgetUpcomingItem(holidayDraft, events, holidays, now);
  const upcomingDate =
    upcomingItem?.kind === 'event' ? upcomingItem.event.date : upcomingItem?.holiday.date;
  const holiday: NativeHolidayWidgetProps = {
    layoutSize: holidayDraft.size,
    name: upcomingItem ? timerUpcomingDisplayName(upcomingItem) : 'Нет событий',
    daysUntil: upcomingItem
      ? (formatTimerUpcomingCountdown(upcomingItem, now) ?? '')
      : '',
    dateLabel: upcomingDate ? format(upcomingDate, 'd MMMM', { locale: ru }) : '',
    graphicSvg: '',
    backgroundImageUri: holidayDraft.backgroundImageUri,
    backgroundDim: holidayDraft.backgroundDim,
    ...holidayColors,
  };

  const statsDraft = draftForWidget(settings, 'StatsWidget');
  const statsSoloDraft = draftForWidget(settings, 'StatsSoloWidget');
  const stats = buildNativeStatsWidgetProps(
    statsDraft,
    themeId,
    records.activeTimer,
    progress,
    layoutSizeToStatsLayout(statsDraft.size, false),
  );
  const statsSolo = buildNativeStatsWidgetProps(
    statsSoloDraft,
    themeId,
    records.activeTimer,
    progress,
    'solo',
  );

  return { timers, holiday, stats, statsSolo };
}

function buildNativeStatsWidgetProps(
  draft: WidgetDraft,
  themeId: string | null,
  activeTimer: ActiveTimer | null,
  progress: ServiceProgress | null,
  layout: NativeStatsLayout,
): NativeStatsWidgetProps {
  const colors = nativeThemeColors(draft.colorChoice === 'app' ? themeId : draft.colorChoice);
  const base: NativeStatsWidgetProps = {
    layout,
    elapsedValue: '—',
    elapsedLabel: 'дней',
    remainingValue: '—',
    remainingLabel: 'дней',
    soloTitle: draft.centerDisplay === 'elapsed' ? 'прошло' : 'осталось',
    soloValue: '—',
    soloLabel: 'дней',
    elapsedDetailLines: [],
    remainingDetailLines: [],
    soloDetailLines: [],
    backgroundImageUri: draft.backgroundImageUri,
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

export async function refreshHomeWidgets(
  _timer?: ActiveTimer | null,
  _progress?: ServiceProgress | null,
): Promise<void> {
  if (!FEATURES.widgets || !isAndroidWidgetAvailable()) {
    return;
  }

  try {
    const { requestWidgetUpdate } = require('react-native-android-widget') as typeof import('react-native-android-widget');
    const { TimerWidget } = require('../widgets/TimerWidget') as typeof import('@/widgets/TimerWidget');
    const { HolidayWidget } = require('../widgets/HolidayWidget') as typeof import('@/widgets/HolidayWidget');
    const { StatsWidget } = require('../widgets/StatsWidget') as typeof import('@/widgets/StatsWidget');
    const models = await loadHomeWidgetModels();
    const timerNames = ['TimerCircular', 'TimerFrame', 'TimerLinear', 'TimerDotGrid', 'TimerWidget'] as const;

    await Promise.all([
      ...timerNames.map((widgetName) =>
        requestWidgetUpdate({
          widgetName,
          renderWidget: () => <TimerWidget {...models.timers[widgetName]} />,
          widgetNotFound: () => undefined,
        }),
      ),
      requestWidgetUpdate({
        widgetName: 'HolidayWidget',
        renderWidget: () => <HolidayWidget {...models.holiday} />,
        widgetNotFound: () => undefined,
      }),
      requestWidgetUpdate({
        widgetName: 'StatsWidget',
        renderWidget: () => <StatsWidget {...models.stats} />,
        widgetNotFound: () => undefined,
      }),
      requestWidgetUpdate({
        widgetName: 'StatsSoloWidget',
        renderWidget: () => <StatsWidget {...models.statsSolo} />,
        widgetNotFound: () => undefined,
      }),
    ]);
  } catch (error) {
    logger.error('РќРµ СѓРґР°Р»РѕСЃСЊ РѕР±РЅРѕРІРёС‚СЊ РІРёРґР¶РµС‚С‹', error);
  }
}

export async function updateTimerWidgets(
  timer: ActiveTimer | null,
  progress: ServiceProgress | null,
): Promise<void> {
  await refreshHomeWidgets(timer, progress);
}
