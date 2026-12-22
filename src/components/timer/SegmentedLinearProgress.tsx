import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ContextMenuTrigger, type ContextMenuPress } from '@/components/common/ContextMenu';
import { CenterDisplayToggle } from '@/components/timer/CenterDisplayToggle';
import type { ProgressBarMode, TimerCenterDisplay } from '@/types/timer';
import type { LinearDisplayValues } from '@/utils/timerCalculations';
import { timerPhotoTextStyles } from '@/components/timer/timerPhotoStyles';
import { colors, useColorTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { progressEmptyColor, progressFillColor } from '@/components/timer/progressSegmentColors';

interface SegmentedLinearProgressProps {
  mode: ProgressBarMode;
  segmentCount: number;
  filledCount: number;
  display: LinearDisplayValues;
  centerDisplay?: TimerCenterDisplay;
  onCenterDisplayChange?: (display: TimerCenterDisplay) => void;
  photoBackground?: boolean;
  onTimerTypePress?: ContextMenuPress;
  onProgressModePress?: ContextMenuPress;
  /** Виджет: полоса на всю ширину, блок по центру по вертикали. */
  layout?: 'default' | 'widget';
  /** Уже известная ширина полосы, чтобы зазоры не прыгали после замера. */
  trackWidth?: number;
  widgetBarHeight?: number;
  widgetNumberSize?: number;
  widgetUnitSize?: number;
  widgetGap?: number;
}

const BAR_HEIGHT = 24;
const SEGMENT_GAP = 2;
const MIN_SEGMENT_WIDTH = 1.5;

function resolveSegmentGap(segmentCount: number, trackWidth: number): number {
  if (segmentCount <= 1) {
    return 0;
  }
  if (trackWidth <= 0) {
    return segmentCount > 120 ? 0 : SEGMENT_GAP;
  }

  const available = trackWidth - segmentCount * MIN_SEGMENT_WIDTH;
  if (available <= 0) {
    return 0;
  }

  return Math.min(SEGMENT_GAP, available / (segmentCount - 1));
}

export function SegmentedLinearProgress({
  mode,
  segmentCount,
  filledCount,
  display,
  centerDisplay = 'remaining',
  onCenterDisplayChange,
  photoBackground = false,
  onTimerTypePress,
  onProgressModePress,
  layout = 'default',
  trackWidth: trackWidthProp,
  widgetBarHeight,
  widgetNumberSize,
  widgetUnitSize,
  widgetGap,
}: SegmentedLinearProgressProps) {
  const isWidget = layout === 'widget';
  const count = Math.max(1, segmentCount);
  const filled = Math.min(count, Math.max(0, filledCount));
  const [measuredTrackWidth, setMeasuredTrackWidth] = useState(0);
  const trackWidth = trackWidthProp && trackWidthProp > 0 ? trackWidthProp : measuredTrackWidth;
  const gap = resolveSegmentGap(count, trackWidth);
  const emptyCount = count - filled;
  const { theme: appTheme, colors: theme } = useColorTheme();
  const fillColor = progressFillColor(theme.text.accent, photoBackground);
  const emptyColor = progressEmptyColor(
    theme.overlay.muted,
    theme.text.secondary,
    appTheme.scheme,
    photoBackground,
  );

  return (
    <View style={[styles.wrapper, isWidget && styles.wrapperWidgetFill]}>
      {isWidget ? <View style={styles.widgetFlexSpacer} /> : null}
      <View style={isWidget ? styles.widgetStack : undefined}>
      <View style={styles.track}>
        {onCenterDisplayChange ? (
          <View style={styles.zoneLabelsRow}>
            <CenterDisplayToggle
              value={centerDisplay}
              onChange={onCenterDisplayChange}
              photoBackground={photoBackground}
            />
          </View>
        ) : null}

        <ContextMenuTrigger
          onPress={onTimerTypePress}
          label="Тип таймера"
          hitSlop={{ top: 10, bottom: 10, left: 0, right: 0 }}
          style={styles.timerHit}
        >
          <View
            style={[
              styles.bar,
              isWidget && styles.barWidget,
              isWidget && widgetBarHeight ? { height: widgetBarHeight } : null,
              { gap },
            ]}
            onLayout={(event) => {
              if (trackWidthProp && trackWidthProp > 0) {
                return;
              }
              const width = event.nativeEvent.layout.width;
              setMeasuredTrackWidth((prev) => (prev === width ? prev : width));
            }}
          >
            {gap === 0 ? (
              <>
                {filled > 0 ? (
                  <View style={[styles.segment, { flex: filled, backgroundColor: fillColor }]} />
                ) : null}
                {emptyCount > 0 ? (
                  <View style={[styles.segment, { flex: emptyCount, backgroundColor: emptyColor }]} />
                ) : null}
              </>
            ) : (
              Array.from({ length: count }, (_, index) => {
                const isFilled = index < filled;
                return (
                  <View
                    key={`${index}-${isFilled ? 'on' : 'off'}`}
                    style={[
                      styles.segment,
                      { backgroundColor: isFilled ? fillColor : emptyColor },
                    ]}
                  />
                );
              })
            )}
          </View>
        </ContextMenuTrigger>
      </View>

      <ContextMenuTrigger
        onPress={onProgressModePress}
        label="Режим прогресс-бара"
        hitSlop={8}
        style={[
          styles.labelRow,
          isWidget && styles.labelRowWidget,
          isWidget && widgetGap != null ? { marginTop: widgetGap } : null,
        ]}
      >
        {display.mode === 'percent' ? (
          <Text
            style={[
              styles.percentText,
              isWidget && styles.percentTextWidget,
              isWidget && widgetNumberSize
                ? { fontSize: widgetNumberSize, lineHeight: widgetNumberSize + 2 }
                : null,
              { color: theme.text.primary },
              photoBackground && timerPhotoTextStyles.heroNumber,
            ]}
          >
            {display.percentText}
          </Text>
        ) : (
          <>
              <Text
                style={[
                  styles.valueText,
                  display.primaryValueFont === 'text' && styles.valueTextWord,
                  isWidget && styles.valueTextWidget,
                  isWidget && widgetNumberSize
                    ? { fontSize: widgetNumberSize, lineHeight: widgetNumberSize + 2 }
                    : null,
                  { color: theme.text.primary },
                  photoBackground && timerPhotoTextStyles.heroNumber,
                ]}
              >
              {display.primaryValue}
            </Text>
            <Text
              style={[
                styles.unitText,
                isWidget && styles.unitTextWidget,
                isWidget && widgetUnitSize
                  ? { fontSize: widgetUnitSize, lineHeight: widgetUnitSize + 2 }
                  : null,
                { color: theme.text.secondary },
                photoBackground && styles.photoText,
              ]}
            >
              {display.unitLabel}
            </Text>
          </>
        )}
      </ContextMenuTrigger>
      </View>
      {isWidget ? <View style={styles.widgetFlexSpacer} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
  },
  wrapperWidgetFill: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
    flexDirection: 'column',
  },
  widgetFlexSpacer: {
    flex: 1,
    minHeight: 0,
  },
  widgetStack: {
    width: '100%',
    alignSelf: 'stretch',
  },
  track: {
    width: '100%',
  },
  zoneLabelsRow: {
    width: '100%',
    marginBottom: 8,
  },
  timerHit: {
    width: '100%',
  },
  bar: {
    flexDirection: 'row',
    width: '100%',
    height: BAR_HEIGHT,
  },
  barWidget: {
    height: 28,
  },
  segment: {
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 12,
    gap: 6,
  },
  labelRowWidget: {
    marginTop: 5,
    width: '100%',
  },
  percentText: {
    fontFamily: typography.fontFamily.display,
    fontSize: 28,
    color: colors.light.text.primary,
    lineHeight: 32,
  },
  valueText: {
    fontFamily: typography.fontFamily.display,
    fontSize: 28,
    color: colors.light.text.primary,
    lineHeight: 32,
  },
  valueTextWord: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 22,
    lineHeight: 28,
  },
  valueTextWidget: {
    fontSize: 22,
    lineHeight: 24,
  },
  percentTextWidget: {
    fontSize: 22,
    lineHeight: 24,
  },
  unitText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    color: colors.light.text.secondary,
  },
  unitTextWidget: {
    fontSize: 13,
    lineHeight: 16,
  },
  photoText: {
    color: '#F2F0EC',
    textShadowColor: 'rgba(0, 0, 0, 0.42)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});
