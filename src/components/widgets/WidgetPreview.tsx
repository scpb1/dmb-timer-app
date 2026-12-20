import { type ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { HomeWidgetPreview } from '@/components/widgets/HomeWidgetPreview';
import { useColorTheme } from '@/theme';
import type { ActiveTimer } from '@/types/timer';
import type { WidgetDraft, WidgetPreviewSize, WidgetTimerKind } from '@/types/widgets';
import type { ServiceProgress, TimeBreakdown } from '@/utils/timerCalculations';
import type { TimerUpcomingItem } from '@/utils/timerUpcoming';
import { useWidgetBackgroundImage } from '@/utils/widgetBackgroundCrop';
import { homeWidgetName, WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import { previewFrameSize } from '@/utils/widgetStudio';
import {
  buildNativeHolidayWidgetProps,
  buildNativeStatsWidgetProps,
  buildNativeTimerWidgetProps,
} from '@/utils/timerWidget';
import { layoutSizeToStatsLayout } from '@/widgets/StatsWidget';
import type { HomeWidgetModels } from '@/widgets/homeWidgetElement';

interface WidgetPreviewProps {
  draft: WidgetDraft;
  size?: WidgetPreviewSize;
  activeTimer: ActiveTimer | null;
  progress: ServiceProgress | null;
  passedBreakdown: TimeBreakdown | null;
  remainingBreakdown: TimeBreakdown | null;
  upcomingItem: TimerUpcomingItem | null;
  frameUpcoming: TimerUpcomingItem | null;
  maxWidth?: number;
  corner?: ReactNode;
  percentDecimalPlaces?: number;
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

export function WidgetPreviewPlaceholder({
  size,
  maxWidth,
}: {
  size: WidgetPreviewSize;
  maxWidth?: number;
}) {
  const fitted = previewFrameSize(size, maxWidth);
  const native = WIDGET_SIZE_DP[size];
  return (
    <View style={[styles.stage, { width: fitted.width }]}>
      <View style={[styles.slot, { width: fitted.width, height: fitted.height }]}>
        <ScaledFit
          designWidth={native.width}
          designHeight={native.height}
          maxWidth={fitted.width}
          maxHeight={fitted.height}
        >
          <View style={{ width: native.width, height: native.height, backgroundColor: '#00000010' }} />
        </ScaledFit>
      </View>
    </View>
  );
}

export function WidgetPreview({
  draft,
  size: sizeOverride,
  activeTimer,
  progress,
  upcomingItem,
  frameUpcoming,
  maxWidth,
  corner,
  percentDecimalPlaces,
}: WidgetPreviewProps) {
  const { themeId } = useColorTheme();
  const size = sizeOverride ?? draft.size;
  const native = WIDGET_SIZE_DP[size];
  const fitted = previewFrameSize(size, maxWidth);
  const croppedUri = useWidgetBackgroundImage(
    draft.backgroundImageUri,
    draft.backgroundFocusX,
    draft.backgroundFocusY,
    native.width,
    native.height,
  );
  const colorId = draft.colorChoice === 'app' ? themeId : draft.colorChoice;
  const widgetName = homeWidgetName(draft.catalogId, size);

  const models = useMemo((): HomeWidgetModels => {
    const viewport = native;
    const timerKind: WidgetTimerKind =
      draft.catalogId === 'frame' ||
      draft.catalogId === 'linear' ||
      draft.catalogId === 'dotGrid' ||
      draft.catalogId === 'circular'
        ? draft.catalogId
        : 'circular';
    const timer = buildNativeTimerWidgetProps({
      draft,
      kind: timerKind,
      themeId: colorId,
      activeTimer,
      progress,
      viewport,
      upcoming: frameUpcoming,
      backgroundImageUri: croppedUri,
      percentDecimalPlaces,
    });
    const holiday = buildNativeHolidayWidgetProps({
      draft,
      themeId: colorId,
      upcoming: upcomingItem,
      viewport,
      backgroundImageUri: croppedUri,
    });
    const stats = buildNativeStatsWidgetProps(
      draft,
      colorId,
      activeTimer,
      progress,
      layoutSizeToStatsLayout(size, draft.catalogId === 'statsSolo', viewport),
      viewport,
      croppedUri,
    );
    return {
      timers: {
        TimerCircular: timer,
        TimerFrame: timer,
        TimerLinear: timer,
        TimerDotGrid: timer,
        TimerDotGridSmall: timer,
        TimerDotGridTall: timer,
      },
      holiday,
      stats,
      statsSolo: { ...stats, layout: 'solo' },
    };
  }, [
    activeTimer,
    colorId,
    croppedUri,
    draft,
    frameUpcoming,
    native,
    progress,
    size,
    upcomingItem,
    percentDecimalPlaces,
  ]);

  return (
    <View style={[styles.stage, { width: fitted.width }]}>
      <View style={[styles.slot, { width: fitted.width, height: fitted.height }]}>
        <ScaledFit
          designWidth={native.width}
          designHeight={native.height}
          maxWidth={fitted.width}
          maxHeight={fitted.height}
        >
          <HomeWidgetPreview name={widgetName} models={models} width={native.width} height={native.height} />
        </ScaledFit>
        {corner}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    alignSelf: 'center',
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

