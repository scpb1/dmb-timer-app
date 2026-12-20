import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PositionedCoverImage } from '@/components/common/PositionedCoverImage';
import { ScreenBackground } from '@/components/common/ScreenBackground';
import { FramedTimerDisplay } from '@/components/timer/FramedTimerDisplay';
import { SegmentedCircularProgress } from '@/components/timer/SegmentedCircularProgress';
import { SegmentedLinearProgress } from '@/components/timer/SegmentedLinearProgress';
import { TimerDotGridDisplay } from '@/components/timer/TimerDotGridDisplay';
import { TimerStatCard } from '@/components/timer/TimerStatCard';
import { WidgetHolidayDisplay } from '@/components/widgets/WidgetHolidayDisplay';
import { WidgetStatsDisplay } from '@/components/widgets/WidgetStatsDisplay';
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
  getLinearDisplayValues,
  getPhaseCardTitle,
  getServiceStatCardPair,
  getStatCardDisplay,
  type ServiceProgress,
  type TimeBreakdown,
} from '@/utils/timerCalculations';
import { previewFrameSize } from '@/utils/widgetStudio';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

const CIRCULAR_DESIGN = 280;
const CHROME_INSET = 12;
const LINEAR_CHROME_INSET = 12;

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
  const photoUri = surface.backgroundImageUri;
  const [trackedUri, setTrackedUri] = useState(photoUri);
  const [photoReady, setPhotoReady] = useState(!photoUri);
  const [painted, setPainted] = useState(false);

  if (trackedUri !== photoUri) {
    setTrackedUri(photoUri);
    setPhotoReady(!photoUri);
  }

  useEffect(() => {
    let alive = true;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (alive) {
          setPainted(true);
        }
      });
    });
    return () => {
      alive = false;
      cancelAnimationFrame(first);
      if (second) {
        cancelAnimationFrame(second);
      }
    };
  }, []);

  const shown = painted && photoReady;

  return (
    <View
      collapsable={false}
      style={[
        styles.chrome,
        {
          width: frame.width,
          height: frame.height,
          borderColor: theme.overlay.border,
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
        <ScreenBackground />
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
  const labels = getCenterDisplayLabels(activeTimer.kind);
  const center = getCenterDisplayValues(
    appearance.progressBarMode,
    progress,
    appearance.percentDecimalPlaces,
    appearance.centerDisplay,
    labels,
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
    return (
      <View style={styles.linearWidgetBody}>
        <SegmentedLinearProgress
          mode={appearance.progressBarMode}
          segmentCount={segmentCount}
          filledCount={filledCount}
          trackWidth={maxWidth}
          display={getLinearDisplayValues(
            appearance.progressBarMode,
            progress,
            appearance.percentDecimalPlaces,
            appearance.centerDisplay,
            labels,
          )}
          centerDisplay={appearance.centerDisplay}
          photoBackground={hasPhoto}
          layout="widget"
        />
      </View>
    );
  }

  if (appearance.kind === 'dotGrid') {
    return (
      <View style={styles.dotGridWidgetBody}>
        <TimerDotGridDisplay
          variant="widget"
          mode={appearance.progressBarMode}
          progress={progress}
          endDate={activeTimer.endDate}
          decimalPlaces={appearance.percentDecimalPlaces}
          timerKind={activeTimer.kind}
          cellShape={appearance.cellShape}
          photoBackground={hasPhoto}
          centerDisplay={appearance.centerDisplay}
          contentWidth={maxWidth}
          contentHeight={maxHeight}
        />
      </View>
    );
  }

  const frameDisplay = getCenterDisplayValues(
    appearance.progressBarMode,
    progress,
    appearance.percentDecimalPlaces,
    appearance.centerDisplay,
    labels,
  );
  const glyph = upcomingItemGlyph(frameUpcoming);

  const frameSide = Math.min(maxWidth, maxHeight);

  return (
    <View style={styles.frameWidgetBody}>
      <FramedTimerDisplay
        layout="widget"
        frameSide={frameSide}
        primaryValue={frameDisplay.primaryValue}
        unitLabel={frameDisplay.unitLabel}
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
  const chromeInset =
    family === 'timer' && (timer.kind === 'linear' || timer.kind === 'dotGrid')
      ? LINEAR_CHROME_INSET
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
            centerDisplay={centerDisplay}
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
