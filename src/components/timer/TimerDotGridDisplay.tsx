import { StyleSheet, View } from 'react-native';

import { ContextMenuTrigger, type ContextMenuPress } from '@/components/common/ContextMenu';
import { TimerDotGridProgressSection } from '@/components/timer/TimerDotGridProgressSection';
import { TimerVizSummaryCard } from '@/components/timer/TimerVizSummaryCard';
import type { DddCountMode, DotGridCellShape, ProgressBarMode, TimerCenterDisplay } from '@/types/timer';
import type { ServiceProgress } from '@/utils/timerCalculations';

/** Горизонтальный padding плашки */
export const TIMER_VIZ_CARD_H_PADDING = 14;

interface TimerDotGridDisplayProps {
  mode: ProgressBarMode;
  progress: ServiceProgress;
  endDate: Date;
  decimalPlaces: number;
  timerKind?: 'service' | 'custom';
  cellShape: DotGridCellShape;
  photoBackground?: boolean;
  upcomingHeadline?: string | null;
  centerDisplay?: TimerCenterDisplay;
  dddCountMode?: DddCountMode;
  onCenterDisplayChange?: (display: TimerCenterDisplay) => void;
  onTimerTypePress?: ContextMenuPress;
  onProgressModePress?: ContextMenuPress;
  onUpcomingPress?: ContextMenuPress;
  /** Виджет: без плашки-сводки, только сетка и легенда. */
  variant?: 'default' | 'widget';
  contentWidth?: number;
  contentHeight?: number;
}

export function TimerDotGridDisplay({
  mode,
  progress,
  endDate,
  decimalPlaces,
  timerKind = 'service',
  cellShape,
  photoBackground = false,
  upcomingHeadline = null,
  centerDisplay = 'remaining',
  dddCountMode = 'calendar',
  onCenterDisplayChange,
  onTimerTypePress,
  onProgressModePress,
  onUpcomingPress,
  variant = 'default',
  contentWidth,
  contentHeight,
}: TimerDotGridDisplayProps) {
  const isWidget = variant === 'widget';
  const grid = (
    <TimerDotGridProgressSection
      mode={mode}
      progress={progress}
      cellShape={cellShape}
      photoBackground={photoBackground}
      layout={isWidget ? 'widget' : 'default'}
      contentWidth={contentWidth}
      contentHeight={contentHeight}
    />
  );

  if (isWidget) {
    return <View style={styles.widgetRoot}>{grid}</View>;
  }

  return (
    <View style={styles.wrapper}>
      <TimerVizSummaryCard
        progress={progress}
        endDate={endDate}
        decimalPlaces={decimalPlaces}
        timerKind={timerKind}
        photoBackground={photoBackground}
        dotGridUnitMode={mode}
        upcomingHeadline={upcomingHeadline}
        centerDisplay={centerDisplay}
        dddCountMode={dddCountMode}
        onCenterDisplayChange={onCenterDisplayChange}
        onHeroPress={onProgressModePress}
        heroLabel="Режим прогресс-бара"
        onUpcomingPress={onUpcomingPress}
      />

      <ContextMenuTrigger onPress={onTimerTypePress} label="Тип таймера" style={styles.timerHit}>
        {grid}
      </ContextMenuTrigger>
    </View>
  );
}

const styles = StyleSheet.create({
  widgetRoot: {
    width: '100%',
    flex: 1,
    alignSelf: 'stretch',
  },
  wrapper: {
    width: '100%',
    gap: 16,
  },
  timerHit: {
    width: '100%',
  },
});
