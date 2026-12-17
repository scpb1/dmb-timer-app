import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { WidgetPreviewSize } from '@/types/widgets';
import {
  WIDGET_GRID_CELL_GAP,
  WIDGET_GRID_TITLE_HEIGHT,
  WIDGET_LAUNCHER_GRID_COLS,
  previewFrameSizeFromGrid,
  widgetGridSpan,
  widgetLauncherCellSize,
} from '@/utils/widgetDraft';

export interface WidgetLauncherGridItem {
  key: string;
  size: WidgetPreviewSize;
  node: ReactNode;
}

interface WidgetLauncherGridProps {
  gridWidth: number;
  items: WidgetLauncherGridItem[];
}

type PlacedItem = WidgetLauncherGridItem & { col: number; row: number };

function packItems(items: WidgetLauncherGridItem[]): PlacedItem[] {
  const occupancy: boolean[][] = [];
  const placed: PlacedItem[] = [];

  const ensureRows = (rows: number) => {
    while (occupancy.length < rows) {
      occupancy.push(Array(WIDGET_LAUNCHER_GRID_COLS).fill(false));
    }
  };

  const canPlace = (row: number, col: number, cols: number, rows: number) => {
    if (col + cols > WIDGET_LAUNCHER_GRID_COLS) {
      return false;
    }
    ensureRows(row + rows);
    for (let r = row; r < row + rows; r += 1) {
      for (let c = col; c < col + cols; c += 1) {
        if (occupancy[r][c]) {
          return false;
        }
      }
    }
    return true;
  };

  const mark = (row: number, col: number, cols: number, rows: number) => {
    for (let r = row; r < row + rows; r += 1) {
      for (let c = col; c < col + cols; c += 1) {
        occupancy[r][c] = true;
      }
    }
  };

  for (const item of items) {
    const { cols, rows } = widgetGridSpan(item.size);
    let found = false;
    for (let row = 0; !found; row += 1) {
      for (let col = 0; col <= WIDGET_LAUNCHER_GRID_COLS - cols; col += 1) {
        if (canPlace(row, col, cols, rows)) {
          mark(row, col, cols, rows);
          placed.push({ ...item, col, row });
          found = true;
          break;
        }
      }
    }
  }

  return placed;
}

function slotMetrics(size: WidgetPreviewSize, gridWidth: number) {
  const frame = previewFrameSizeFromGrid(size, gridWidth);
  return {
    frame,
    slotHeight: frame.height + WIDGET_GRID_TITLE_HEIGHT,
  };
}

/** Верх следующего ряда = низ предыдущего (превью + подпись), без лишней ячейки сетки. */
function buildRowTops(placed: PlacedItem[], gridWidth: number): Map<number, number> {
  const tops = new Map<number, number>();
  tops.set(0, 0);

  const starts = [...new Set(placed.map((item) => item.row))].sort((a, b) => a - b);
  for (const start of starts) {
    const bandItems = placed.filter((item) => item.row === start);
    const span = Math.max(...bandItems.map((item) => widgetGridSpan(item.size).rows));
    const bandHeight = Math.max(
      ...bandItems.map((item) => slotMetrics(item.size, gridWidth).slotHeight),
    );
    const top = tops.get(start) ?? 0;
    tops.set(start + span, top + bandHeight);
  }

  return tops;
}

/** Раскладка превью виджетов в сетке лаунчера 4×N. */
export function WidgetLauncherGrid({ gridWidth, items }: WidgetLauncherGridProps) {
  const cell = widgetLauncherCellSize(gridWidth);
  const gap = WIDGET_GRID_CELL_GAP;
  const placed = packItems(items);
  const rowTops = buildRowTops(placed, gridWidth);

  const height = placed.reduce((max, item) => {
    const { slotHeight } = slotMetrics(item.size, gridWidth);
    const top = rowTops.get(item.row) ?? 0;
    return Math.max(max, top + slotHeight);
  }, 0);

  return (
    <View style={[styles.root, { width: gridWidth, height }]}>
      {placed.map((item) => {
        const { frame, slotHeight } = slotMetrics(item.size, gridWidth);
        const top = rowTops.get(item.row) ?? 0;
        return (
          <View
            key={item.key}
            style={{
              position: 'absolute',
              left: Math.round(item.col * (cell + gap)),
              top: Math.round(top),
              width: frame.width,
              height: slotHeight,
            }}
          >
            {item.node}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    alignSelf: 'center',
  },
});