import { memo, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';

import { DotGridCell, DotGridLegendMark } from '@/components/timer/DotGridCell';
import type { DotGridCellShape, ProgressBarMode } from '@/types/timer';
import {
  fitDotGridLayoutForWidth,
  fitWidgetDotGridLayout,
  getDotGridMetrics,
  type ServiceProgress,
} from '@/utils/timerCalculations';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { withAlpha } from '@/utils/color';

export const TIMER_VIZ_GRID_H_PADDING = 2;

/** Совпадает с paddingHorizontal в HomeScreen scrollContent (24 × 2) */
const DOT_GRID_SCROLL_H_PADDING = 48;

function LegendEntry({
  shape,
  markKind,
  accent,
  emptyBorder,
  label,
  muted,
}: {
  shape: DotGridCellShape;
  markKind: 'filled' | 'empty' | 'final';
  accent: string;
  emptyBorder: string;
  label: string;
  muted: string;
}) {
  return (
    <View style={styles.legendEntry}>
      <DotGridLegendMark
        shape={shape}
        kind={markKind}
        accent={accent}
        emptyBorder={emptyBorder}
      />
      <Text style={[styles.legendItem, { color: muted }]}>{label}</Text>
    </View>
  );
}

interface TimerDotGridProgressSectionProps {
  mode: ProgressBarMode;
  progress: ServiceProgress;
  cellShape: DotGridCellShape;
  photoBackground?: boolean;
  /** Виджет: колонки и размер ячеек под пропорции области. */
  layout?: 'default' | 'widget';
  contentWidth?: number;
  contentHeight?: number;
}

export const TimerDotGridProgressSection = memo(function TimerDotGridProgressSection({
  mode,
  progress,
  cellShape,
  photoBackground = false,
  layout = 'default',
  contentWidth,
  contentHeight,
}: TimerDotGridProgressSectionProps) {
  const theme = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const gridProgress = useMemo(
    () => ({
      phase: progress.phase,
      totalDays: progress.totalDays,
      daysPassed: progress.daysPassed,
      progressPercent: progress.progressPercent,
    }),
    [progress.daysPassed, progress.phase, progress.progressPercent, progress.totalDays],
  );
  const metrics = useMemo(() => getDotGridMetrics(mode, gridProgress), [gridProgress, mode]);
  const estimatedSectionWidth = Math.max(0, windowWidth - DOT_GRID_SCROLL_H_PADDING);
  const [measuredSectionWidth, setMeasuredSectionWidth] = useState(0);
  const [measuredSectionHeight, setMeasuredSectionHeight] = useState(0);
  const isWidget = layout === 'widget';

  const sectionWidth =
    contentWidth ?? (measuredSectionWidth > 0 ? measuredSectionWidth : estimatedSectionWidth);
  const sectionHeight = contentHeight ?? measuredSectionHeight;

  const accent = photoBackground ? '#F2F0EC' : theme.text.accent;
  const emptyBorder = photoBackground
    ? 'rgba(242, 240, 236, 0.45)'
    : withAlpha(theme.text.secondary, 0.45);
  const muted = photoBackground ? 'rgba(242, 240, 236, 0.78)' : theme.text.secondary;

  const innerWidth =
    isWidget && contentWidth != null
      ? contentWidth
      : Math.max(0, sectionWidth - TIMER_VIZ_GRID_H_PADDING * 2);

  const gridLayout = useMemo(() => {
    if (isWidget && sectionHeight > 0 && innerWidth > 0) {
      return fitWidgetDotGridLayout(innerWidth, sectionHeight, metrics.total, mode);
    }
    return { ...fitDotGridLayoutForWidth(innerWidth, metrics.columns, mode), inset: 0 };
  }, [innerWidth, isWidget, metrics.columns, metrics.total, mode, sectionHeight]);

  const { columns, cellSize, gap, inset } = gridLayout;
  const gridContentWidth = columns * cellSize + gap * Math.max(0, columns - 1);

  const onSectionLayout = (event: LayoutChangeEvent) => {
    if (contentWidth != null && contentHeight != null) {
      return;
    }
    const { width, height } = event.nativeEvent.layout;
    if (width > 0) {
      setMeasuredSectionWidth((prev) => (prev === width ? prev : width));
    }
    if (height > 0) {
      setMeasuredSectionHeight((prev) => (prev === height ? prev : height));
    }
  };

  const gridRows = (
    <View style={[styles.gridWrap, { width: gridContentWidth }]}>
      {Array.from({ length: Math.ceil(metrics.total / columns) }, (_, row) => {
        const rowStart = row * columns;
        const rowCount = Math.min(columns, metrics.total - rowStart);
        const rowCountTotal = Math.ceil(metrics.total / columns);

        return (
          <View
            key={row}
            style={[
              styles.gridRow,
              {
                width: gridContentWidth,
                gap,
                marginBottom: row < rowCountTotal - 1 ? gap : 0,
              },
            ]}
          >
            {Array.from({ length: rowCount }, (_, col) => {
              const index = rowStart + col;
              const filled = index < metrics.passed;
              const isFinal = index === metrics.total - 1;
              return (
                <View
                  key={index}
                  style={[styles.cellSlot, { width: cellSize, height: cellSize }]}
                >
                  <DotGridCell
                    shape={cellShape}
                    filled={filled}
                    isFinal={isFinal}
                    accent={accent}
                    emptyBorder={emptyBorder}
                    cellSize={cellSize}
                  />
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );

  return (
    <View
      style={[styles.dotSection, isWidget && styles.dotSectionWidget]}
      onLayout={onSectionLayout}
    >
      {isWidget ? (
        <View
          style={[
            styles.widgetCanvas,
            sectionHeight > 0 ? { height: sectionHeight, width: innerWidth } : { width: innerWidth },
            { padding: inset },
          ]}
        >
          {gridRows}
        </View>
      ) : (
        <>
          {gridRows}
          <View
            style={[
              styles.legend,
              innerWidth > 0 ? { width: innerWidth, alignSelf: 'center' } : null,
            ]}
          >
            <LegendEntry
              shape={cellShape}
              markKind="filled"
              accent={accent}
              emptyBorder={emptyBorder}
              label={`Прошло (${metrics.passed})`}
              muted={muted}
            />
            <LegendEntry
              shape={cellShape}
              markKind="empty"
              accent={accent}
              emptyBorder={emptyBorder}
              label={`Осталось (${metrics.remaining})`}
              muted={muted}
            />
            <LegendEntry
              shape={cellShape}
              markKind="final"
              accent={accent}
              emptyBorder={emptyBorder}
              label="Дембель"
              muted={muted}
            />
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  dotSection: {
    width: '100%',
    alignItems: 'center',
  },
  dotSectionWidget: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  widgetCanvas: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridWrap: {
    alignSelf: 'center',
    maxWidth: '100%',
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  cellSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    maxWidth: '100%',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 4,
  },
  legendEntry: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minWidth: 0,
  },
  legendItem: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 11,
  },
});