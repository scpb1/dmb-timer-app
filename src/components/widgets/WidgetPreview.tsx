import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { PositionedCoverImage } from '@/components/common/PositionedCoverImage';
import { FramedTimerDisplay } from '@/components/timer/FramedTimerDisplay';
import { SegmentedCircularProgress } from '@/components/timer/SegmentedCircularProgress';
import { SegmentedLinearProgress } from '@/components/timer/SegmentedLinearProgress';
import { TimerStatCard } from '@/components/timer/TimerStatCard';
import { WidgetHolidayDisplay } from '@/components/widgets/WidgetHolidayDisplay';
import { WidgetStatsDisplay } from '@/components/widgets/WidgetStatsDisplay';
import { useImageSizeState } from '@/hooks/useImageSize';
import { getCachedTimerSettings } from '@/services/timerSettingsRepository';
import type { ActiveTimer } from '@/types/timer';
import type { TimerCenterDisplay } from '@/types/timer';
import type {
  WidgetCatalogId,
  WidgetFamily,
  WidgetHolidayAppearance,
  WidgetPreviewSize,
  WidgetStatsAppearance,
  WidgetSurfaceAppearance,
  WidgetTimerAppearance,
} from '@/types/widgets';
import { upcomingItemGlyph, type TimerUpcomingItem } from '@/utils/timerUpcoming';
import { getBackgroundScrimColor } from '@/utils/timerBackground';
import {
  getCenterDisplayLabels,
  getCenterDisplayValues,
  getDotGridMetrics,
  getLinearDisplayValues,
  getPhaseCardTitle,
  getServiceStatCardPair,
  getStatCardDisplay,
  type ServiceProgress,
  type TimeBreakdown,
} from '@/utils/timerCalculations';
import { buildDotGridSvg } from '@/utils/widgetGraphics';
import { WIDGET_PADDING, linearWidgetMetrics } from '@/utils/widgetLayout';
import { useWidgetPhotoBorderColor } from '@/utils/widgetPhotoBorder';
import { nativeThemeColors, previewFrameSize } from '@/utils/widgetStudio';
import { buildWidgetCardBackgroundSvg } from '@/utils/widgetFaceSvg';
import { layout, useAppTheme, useColorTheme } from '@/theme';
import { typography } from '@/theme/typography';

const CIRCULAR_DESIGN = 280;
const CHROME_INSET = 12;

interface WidgetPreviewProps {
  catalogId: WidgetCatalogId;
  family: WidgetFamily;
  size: WidgetPreviewSize;
  centerDisplay: TimerCenterDisplay;
  timer: WidgetTimerAppearance;
  holiday: WidgetHolidayAppearance;
  stats: WidgetStatsAppearance;
  activeTimer: ActiveTimer | null;
  progress: ServiceProgress | null;
  passedBreakdown: TimeBreakdown | null;
  remainingBreakdown: TimeBreakdown | null;
  upcomingItem: TimerUpcomingItem | null;
  frameUpcoming: TimerUpcomingItem | null;
  /** Не шире колонки списка. */
  maxWidth?: number;
  /** Например флажок в правом верхнем углу примера. */
  corner?: ReactNode;
}

function ScaledFit({
  designWidth,
  designHeight,
  maxWidth,
  maxHeight,
  children,
}: {
  designWidth: number;
  designHeight: number;
  maxWidth: number;
  maxHeight: number;
  children: ReactNode;
}) {
  const scale = Math.min(maxWidth / designWidth, maxHeight / designHeight);
  const width = Math.round(designWidth * scale);
  const height = Math.round(designHeight * scale);

  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <View
        style={{
          width: designWidth,
          height: designHeight,
          position: 'absolute',
          left: (width - designWidth) / 2,
          top: (height - designHeight) / 2,
          transform: [{ scale }],
        }}
      >
        {children}
      </View>
    </View>
  );
}

function fittedFrame(size: WidgetPreviewSize, gridWidth?: number) {
  return previewFrameSize(size, gridWidth);
}

function WidgetChrome({
  surface,
  corner,
  frame,
  contentInset = CHROME_INSET,
  contentAlign = 'center',
  children,
}: {
  corner?: ReactNode;
  frame: { width: number; height: number };
  surface: WidgetSurfaceAppearance;
  contentInset?: number;
  contentAlign?: 'center' | 'stretch';
  children: ReactNode;
}) {
  const theme = useAppTheme();
  const { theme: colorTheme } = useColorTheme();
  const photoUri = surface.backgroundImageUri;
  const photoBorder = useWidgetPhotoBorderColor(photoUri);
  const photoSize = useImageSizeState(photoUri);
  const [trackedUri, setTrackedUri] = useState(photoUri);
  const [photoReady, setPhotoReady] = useState(!photoUri);
  const [painted, setPainted] = useState(false);

  if (trackedUri !== photoUri) {
    setTrackedUri(photoUri);
    setPhotoReady(!photoUri);
  }

  useEffect(() => {
    let alive = true;
    let first = 0;
    let second = 0;
    first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (alive) {
          setPainted(true);
        }
      });
    });
    return () => {
      alive = false;
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  const shown = painted && (photoReady || photoSize.failed);

  return (
    <View
      collapsable={false}
      style={[
        styles.chrome,
        {
          width: frame.width,
          height: frame.height,
          borderColor: photoUri ? (photoBorder ?? theme.overlay.border) : theme.overlay.border,
          backgroundColor: theme.background.start,
        },
      ]}
    >
      {photoUri ? (
        <>
          <PositionedCoverImage
            uri={photoUri}
            focusX={surface.backgroundFocusX}
            focusY={surface.backgroundFocusY}
            width={frame.width}
            height={frame.height}
            precise
            onReady={() => setPhotoReady(true)}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: getBackgroundScrimColor(surface.backgroundDim) },
            ]}
          />
        </>
      ) : (
        <SvgXml
          xml={buildWidgetCardBackgroundSvg(colorTheme.id, frame.width, frame.height)}
          width={frame.width}
          height={frame.height}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          styles.chromeInner,
          { padding: contentInset, alignItems: contentAlign === 'stretch' ? 'stretch' : 'center' },
        ]}
      >
        {children}
      </View>
      {corner ? <View style={styles.corner}>{corner}</View> : null}
      {shown ? null : (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.background.start }]}
        />
      )}
    </View>
  );
}

function TimerBody({
  appearance,
  activeTimer,
  progress,
  frameUpcoming,
  size,
  maxWidth: frameMaxWidth,
  contentInset = CHROME_INSET,
}: {
  appearance: WidgetTimerAppearance;
  activeTimer: ActiveTimer;
  progress: ServiceProgress;
  frameUpcoming: TimerUpcomingItem | null;
  size: WidgetPreviewSize;
  maxWidth?: number;
  contentInset?: number;
}) {
  const hasPhoto = Boolean(appearance.backgroundImageUri);
  const { theme: colorTheme } = useColorTheme();
  const labels = getCenterDisplayLabels(activeTimer.kind);
  const dddCountMode = getCachedTimerSettings()?.dddCountMode ?? 'calendar';
  const center = getCenterDisplayValues(
    appearance.progressBarMode,
    progress,
    appearance.percentDecimalPlaces,
    appearance.centerDisplay,
    labels,
    { dddCountMode },
  );
  const filledCount = progress.filledSegments[appearance.progressBarMode];
  const segmentCount = progress.segmentCounts[appearance.progressBarMode];
  const frame = fittedFrame(size, frameMaxWidth);
  const maxWidth = frame.width - contentInset * 2;
  const maxHeight = frame.height - contentInset * 2;

  if (appearance.kind === 'circular') {
    return (
      <ScaledFit
        designWidth={CIRCULAR_DESIGN}
        designHeight={CIRCULAR_DESIGN}
        maxWidth={maxWidth}
        maxHeight={maxHeight}
      >
        <SegmentedCircularProgress
          size={CIRCULAR_DESIGN}
          segmentCount={segmentCount}
          filledCount={filledCount}
          primaryValue={center.primaryValue}
          primaryValueFont={center.primaryValueFont}
          secondaryValue={center.secondaryValue}
          unitLabel={center.unitLabel}
          progressBarMode={appearance.progressBarMode}
          percentDecimalPlaces={appearance.percentDecimalPlaces}
          photoBackground={hasPhoto}
          centerDisplay={appearance.centerDisplay}
        />
      </ScaledFit>
    );
  }

  if (appearance.kind === 'linear') {
    const metrics = linearWidgetMetrics(frame.width, frame.height);
    return (
      <View style={styles.linearWidgetBody}>
        <SegmentedLinearProgress
          mode={appearance.progressBarMode}
          segmentCount={segmentCount}
          filledCount={filledCount}
          trackWidth={metrics.barWidth}
          display={getLinearDisplayValues(
            appearance.progressBarMode,
            progress,
            appearance.percentDecimalPlaces,
            appearance.centerDisplay,
            labels,
            { dddCountMode },
          )}
          centerDisplay={appearance.centerDisplay}
          photoBackground={hasPhoto}
          layout="widget"
          widgetBarHeight={metrics.barHeight}
          widgetNumberSize={metrics.numberSize}
          widgetUnitSize={metrics.unitSize}
          widgetGap={metrics.gap}
        />
      </View>
    );
  }

  if (appearance.kind === 'dotGrid') {
    const metrics = getDotGridMetrics(appearance.progressBarMode, progress);
    const colors = nativeThemeColors(colorTheme.id);
    const svg = buildDotGridSvg(
      metrics.total,
      metrics.passed,
      appearance.cellShape,
      colors,
      colorTheme.id,
      size,
      appearance.progressBarMode,
      metrics.total,
      { width: Math.max(1, maxWidth), height: Math.max(1, maxHeight) },
      hasPhoto,
    );
    return (
      <View style={styles.dotGridWidgetBody}>
        <SvgXml xml={svg} width={Math.max(1, maxWidth)} height={Math.max(1, maxHeight)} />
      </View>
    );
  }

  const glyph = upcomingItemGlyph(frameUpcoming);

  const frameSide = Math.min(maxWidth, maxHeight);

  return (
    <View style={styles.frameWidgetBody}>
      <FramedTimerDisplay
        layout="widget"
        frameSide={frameSide}
        primaryValue={center.primaryValue}
        primaryValueFont={center.primaryValueFont}
        unitLabel={center.unitLabel}
        upcoming={frameUpcoming}
        glyph={glyph}
        photoBackground={hasPhoto}
        centerDisplay={appearance.centerDisplay}
      />
    </View>
  );
}

export function WidgetPreviewPlaceholder({
  size,
  maxWidth,
}: {
  size: WidgetPreviewSize;
  maxWidth?: number;
}) {
  const theme = useAppTheme();
  const fitted = fittedFrame(size, maxWidth);

  return (
    <View style={[styles.stage, { width: fitted.width }]}>
      <View
        style={[
          styles.chrome,
          {
            width: fitted.width,
            height: fitted.height,
            borderColor: theme.overlay.border,
            backgroundColor: theme.background.start,
          },
        ]}
      />
    </View>
  );
}

export function WidgetPreview({
  catalogId,
  family,
  size,
  centerDisplay,
  timer,
  holiday,
  stats,
  activeTimer,
  progress,
  passedBreakdown,
  remainingBreakdown,
  upcomingItem,
  frameUpcoming,
  maxWidth,
  corner,
}: WidgetPreviewProps) {
  const theme = useAppTheme();
  const surface =
    family === 'timer' ? timer : family === 'holiday' ? holiday : stats;
  const hasPhoto = Boolean(surface.backgroundImageUri);
  const phase = progress?.phase ?? 'active';
  const fitted = fittedFrame(size, maxWidth);
  const linearMetrics =
    family === 'timer' && timer.kind === 'linear'
      ? linearWidgetMetrics(fitted.width, fitted.height)
      : null;
  const chromeInset =
    linearMetrics
      ? linearMetrics.pad
      : family === 'timer' && timer.kind === 'dotGrid'
        ? WIDGET_PADDING.dotGrid
        : CHROME_INSET;
  const chromeContentAlign =
    family === 'timer' && (timer.kind === 'linear' || timer.kind === 'dotGrid')
      ? 'stretch'
      : family === 'holiday' || family === 'stats'
        ? 'stretch'
        : 'center';
  const contentWidth = fitted.width - chromeInset * 2;
  const contentHeight = fitted.height - chromeInset * 2;

  let body: ReactNode = (
    <Text style={[styles.empty, { color: theme.text.secondary }]}>Нет дат таймера</Text>
  );

  if (family === 'timer' && activeTimer && progress) {
    body = (
      <TimerBody
        appearance={timer}
        activeTimer={activeTimer}
        progress={progress}
        frameUpcoming={frameUpcoming}
        size={size}
        maxWidth={maxWidth}
        contentInset={chromeInset}
      />
    );
  }

  if (family === 'holiday') {
    const upcomingGlyph = upcomingItemGlyph(upcomingItem);
    body =
      upcomingItem && upcomingGlyph ? (
        <View style={styles.holidayWidgetBody}>
          <WidgetHolidayDisplay
            item={upcomingItem}
            glyph={upcomingGlyph}
            size={size}
            photoBackground={hasPhoto}
          />
        </View>
      ) : (
        <Text style={[styles.empty, { color: theme.text.secondary }]}>Нет событий</Text>
      );
  }

  if (family === 'stats' && activeTimer && progress && passedBreakdown && remainingBreakdown) {
  const pair =
      phase === 'active'
        ? getServiceStatCardPair(progress, passedBreakdown, remainingBreakdown, stats.mode)
        : null;
    const phaseDisplay = getStatCardDisplay(
      phase === 'before' ? remainingBreakdown : passedBreakdown,
      stats.mode,
      { phase, kind: activeTimer.kind, progress },
    );
    const soloDisplay =
      catalogId === 'statsSolo' && pair
        ? centerDisplay === 'elapsed'
          ? pair.elapsed
          : pair.remaining
        : phaseDisplay;
    const soloTitle =
      catalogId === 'statsSolo'
        ? centerDisplay === 'elapsed'
          ? 'прошло'
          : 'осталось'
        : undefined;

    body =
      catalogId === 'statsSolo' ? (
        <View style={styles.statsWidgetBody}>
          <WidgetStatsDisplay
            layout="solo"
            size={size}
            elapsed={pair?.elapsed ?? soloDisplay}
            remaining={pair?.remaining ?? soloDisplay}
            solo={soloDisplay}
            soloTitle={soloTitle ?? getPhaseCardTitle(phase, activeTimer.kind)}
            photoBackground={hasPhoto}
          />
        </View>
      ) : phase === 'active' && pair ? (
        <View style={styles.statsWidgetBody}>
          <WidgetStatsDisplay
            layout="dual"
            size={size}
            elapsed={pair.elapsed}
            remaining={pair.remaining}
            photoBackground={hasPhoto}
          />
        </View>
      ) : (
        <View style={styles.statsWidgetBody}>
          <ScaledFit
            designWidth={280}
            designHeight={120}
            maxWidth={contentWidth}
            maxHeight={contentHeight}
          >
            <TimerStatCard
              title={getPhaseCardTitle(phase, activeTimer.kind)}
              display={phaseDisplay}
              photoBackground={hasPhoto}
              showBorder={false}
            />
          </ScaledFit>
        </View>
      );
  }

  return (
    <View style={[styles.stage, { width: fitted.width }]}>
      <WidgetChrome
        surface={surface}
        corner={corner}
        frame={fitted}
        contentInset={chromeInset}
        contentAlign={chromeContentAlign}
      >
        {body}
      </WidgetChrome>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    alignSelf: 'center',
  },
  chrome: {
    borderRadius: layout.cardBorderRadius,
    overflow: 'hidden',
    borderWidth: 1,
  },
  chromeInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linearWidgetBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  dotGridWidgetBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  frameWidgetBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  holidayWidgetBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  statsWidgetBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 2,
  },
  empty: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    textAlign: 'center',
  },
});
