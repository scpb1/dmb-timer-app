import { addDays, format, startOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';

import type { ProgressBarMode, TimerPhase } from '@/types/timer';

import { getProgressBarSegmentCount } from '@/utils/timer/progress';
import type { DotGridMetrics, ServiceProgress } from '@/utils/timer/types';

const DOT_GRID_COLUMNS = 20;

/** Всего ячеек недель/месяцев на сетке — те же целые единицы, что у сегментов прогресс-бара */
export function getDotGridUnitTotal(mode: 'weeks' | 'months', totalDays: number): number {
  return getProgressBarSegmentCount(mode, totalDays);
}

/** Сколько единиц сетки уже «прошло» (последняя ячейка — дембель). */
export function getDotGridPassedUnits(
  totalUnits: number,
  totalDays: number,
  daysPassed: number,
  phase: TimerPhase,
): number {
  if (phase === 'before') {
    return 0;
  }
  if (phase === 'after') {
    return totalUnits;
  }
  const days = Math.max(1, totalDays);
  const passedDays = Math.max(0, Math.min(days, daysPassed));
  if (passedDays <= 0) {
    return 0;
  }
  if (passedDays >= days) {
    return totalUnits;
  }
  return Math.min(totalUnits - 1, Math.floor((passedDays * totalUnits) / days));
}

/** Оставшиеся единицы на сетке до дембеля (включая дембельскую ячейку в «осталось»). */
export function getDotGridUnitsLeft(
  mode: 'weeks' | 'months',
  progress: Pick<ServiceProgress, 'phase' | 'totalDays' | 'daysPassed' | 'daysUntilStart'>,
): number {
  const total = getDotGridUnitTotal(mode, progress.totalDays);
  if (progress.phase === 'before') {
    const days = Math.max(1, progress.totalDays);
    return Math.max(
      0,
      Math.min(total, Math.ceil((progress.daysUntilStart * total) / days)),
    );
  }
  if (progress.phase === 'after') {
    return 0;
  }
  const passed = getDotGridPassedUnits(total, progress.totalDays, progress.daysPassed, progress.phase);
  return Math.max(0, total - passed);
}

/** Сколько единиц сетки уже прошло (для режима «прошло» на плашке). */
export function getDotGridUnitsPassed(
  mode: 'weeks' | 'months',
  progress: Pick<ServiceProgress, 'phase' | 'totalDays' | 'daysPassed'>,
): number {
  const total = getDotGridUnitTotal(mode, progress.totalDays);
  return getDotGridPassedUnits(total, progress.totalDays, progress.daysPassed, progress.phase);
}

const DOT_GRID_MIN_CELL = 7;
const WIDGET_DOT_GRID_MIN_CELL = 3;
const DOT_GRID_MIN_GAP = 2;
const DOT_GRID_MAX_GAP = 14;
export const WIDGET_DOT_GRID_LEGEND_GAP = 4;

export function widgetDotGridLegendHeight(cellSize: number): number {
  return cellSize + WIDGET_DOT_GRID_LEGEND_GAP;
}

export function baseDotGridGap(mode: ProgressBarMode): number {
  switch (mode) {
    case 'months':
      return 5;
    case 'weeks':
      return 4;
    case 'percent':
      return 3;
    case 'days':
    default:
      return 2;
  }
}

/** Ширина известна — домашний экран, фиксированные колонки по режиму. */
export function fitDotGridLayoutForWidth(
  innerWidth: number,
  columns: number,
  mode: ProgressBarMode,
): { columns: number; cellSize: number; gap: number } {
  if (innerWidth <= 0 || columns <= 0) {
    return { columns: Math.max(1, columns), cellSize: DOT_GRID_MIN_CELL, gap: baseDotGridGap(mode) };
  }
  let gap = baseDotGridGap(mode);
  let cellSize = (innerWidth - gap * (columns - 1)) / columns;
  if (cellSize < DOT_GRID_MIN_CELL && columns > 1) {
    gap = Math.min(
      DOT_GRID_MAX_GAP,
      Math.max(DOT_GRID_MIN_GAP, (innerWidth - columns * DOT_GRID_MIN_CELL) / (columns - 1)),
    );
    cellSize = (innerWidth - gap * (columns - 1)) / columns;
  }
  return { columns, cellSize: Math.max(DOT_GRID_MIN_CELL, cellSize), gap };
}

/** Виджет: сетка с одинаковым отступом от рамки со всех сторон. */
export function fitWidgetDotGridLayout(
  innerWidth: number,
  innerHeight: number,
  total: number,
  mode: ProgressBarMode,
): { columns: number; cellSize: number; gap: number; inset: number } {
  if (innerWidth <= 0 || innerHeight <= 0 || total <= 0) {
    const fallbackCell = mode === 'days' ? 4 : WIDGET_DOT_GRID_MIN_CELL;
    return { columns: 1, cellSize: fallbackCell, gap: baseDotGridGap(mode), inset: 0 };
  }

  const minCell = mode === 'days' ? 4 : WIDGET_DOT_GRID_MIN_CELL;
  const maxColumns = Math.min(
    total,
    Math.max(1, Math.floor((innerWidth + DOT_GRID_MIN_GAP) / (minCell + DOT_GRID_MIN_GAP))),
  );

  let best: { columns: number; cellSize: number; gap: number; inset: number; score: number } | null =
    null;

  for (let columns = maxColumns; columns >= 1; columns -= 1) {
    const rows = Math.ceil(total / columns);
    const gap =
      columns > 1
        ? mode === 'days'
          ? 1
          : Math.min(DOT_GRID_MAX_GAP, Math.max(DOT_GRID_MIN_GAP, baseDotGridGap(mode)))
        : 0;
    const cell = Math.min(
      Math.floor((innerWidth - gap * Math.max(0, columns - 1)) / columns),
      Math.floor((innerHeight - gap * Math.max(0, rows - 1)) / rows),
    );
    if (cell < minCell) {
      continue;
    }
    const gridWidth = columns * cell + gap * Math.max(0, columns - 1);
    const gridHeight = rows * cell + gap * Math.max(0, rows - 1);
    if (gridWidth > innerWidth || gridHeight > innerHeight) {
      continue;
    }
    const inset = Math.floor(Math.min((innerWidth - gridWidth) / 2, (innerHeight - gridHeight) / 2));
    const fill = (gridWidth / innerWidth) * (gridHeight / innerHeight);
    const score = cell * 100000 + Math.round(fill * 1000) + columns;
    if (!best || score > best.score) {
      best = { columns, cellSize: cell, gap, inset, score };
    }
  }

  if (best) {
    return {
      columns: best.columns,
      cellSize: best.cellSize,
      gap: best.gap,
      inset: best.inset,
    };
  }

  const maxFitColumns = Math.min(total, Math.max(1, Math.floor(innerWidth)));
  let fallback: { columns: number; cellSize: number; gap: number; inset: number; score: number } | null =
    null;
  for (let columns = maxFitColumns; columns >= 1; columns -= 1) {
    const rows = Math.ceil(total / columns);
    const gap = columns > 1 ? (mode === 'days' ? 1 : DOT_GRID_MIN_GAP) : 0;
    const cellSize = Math.floor(
      Math.min(
        (innerWidth - gap * Math.max(0, columns - 1)) / columns,
        (innerHeight - gap * Math.max(0, rows - 1)) / rows,
      ),
    );
    if (cellSize < 1) {
      continue;
    }
    const gridWidth = columns * cellSize + gap * Math.max(0, columns - 1);
    const gridHeight = rows * cellSize + gap * Math.max(0, rows - 1);
    if (gridWidth > innerWidth || gridHeight > innerHeight) {
      continue;
    }
    const inset = Math.max(
      0,
      Math.floor(Math.min((innerWidth - gridWidth) / 2, (innerHeight - gridHeight) / 2)),
    );
    const fill = (gridWidth / innerWidth) * (gridHeight / innerHeight);
    const score = cellSize * 100000 + Math.round(fill * 1000) + columns;
    if (!fallback || score > fallback.score) {
      fallback = { columns, cellSize, gap, inset, score };
    }
  }

  if (fallback) {
    return {
      columns: fallback.columns,
      cellSize: fallback.cellSize,
      gap: fallback.gap,
      inset: fallback.inset,
    };
  }

  return { columns: 1, cellSize: 1, gap: 0, inset: 0 };
}

/** Число колонок сетки по режиму */
export function getDotGridColumnCount(mode: ProgressBarMode, total: number): number {
  switch (mode) {
    case 'months':
      return 6;
    case 'weeks':
      return 10;
    case 'percent':
      return 10;
    case 'days':
    default:
      return total >= DOT_GRID_COLUMNS ? DOT_GRID_COLUMNS : Math.max(1, total);
  }
}

export function getDotGridMetrics(
  mode: ProgressBarMode,
  progress: Pick<ServiceProgress, 'phase' | 'totalDays' | 'daysPassed' | 'progressPercent'>,
): DotGridMetrics {
  const totalDays = Math.max(1, progress.totalDays);
  let total: number;
  let passed: number;

  switch (mode) {
    case 'percent':
      total = 100;
      passed =
        progress.phase === 'before'
          ? 0
          : progress.phase === 'after'
            ? 100
            : Math.min(100, Math.floor(progress.progressPercent));
      break;
    case 'weeks':
      total = getDotGridUnitTotal('weeks', totalDays);
      passed = getDotGridPassedUnits(
        total,
        totalDays,
        progress.daysPassed,
        progress.phase,
      );
      break;
    case 'months':
      total = getDotGridUnitTotal('months', totalDays);
      passed = getDotGridPassedUnits(
        total,
        totalDays,
        progress.daysPassed,
        progress.phase,
      );
      break;
    case 'days':
    default:
      total = totalDays;
      passed =
        progress.phase === 'before'
          ? 0
          : progress.phase === 'after'
            ? total
            : Math.min(total, progress.daysPassed);
      break;
  }

  const remaining = Math.max(0, total - passed);
  const columns = getDotGridColumnCount(mode, total);

  const title =
    mode === 'days'
      ? `Каждая точка — день службы (${total})`
      : mode === 'weeks'
        ? `Каждая точка — неделя (${total})`
        : mode === 'months'
          ? `Каждая точка — месяц (${total})`
          : 'Каждая точка — 1%';

  return { total, passed, remaining, columns, title };
}

/** Метки месяцев слева/справа от сетки дней (только режим «дни») */
export function getDotGridMonthSideLabels(
  startDate: Date,
  totalDays: number,
): { left: string[]; right: string[] } {
  if (totalDays <= 0) {
    return { left: [], right: [] };
  }
  const start = startOfDay(startDate);
  const picks = [0, Math.floor(totalDays / 3), Math.floor((2 * totalDays) / 3)];
  const left = picks.map((offset) =>
    format(addDays(start, offset), 'LLL', { locale: ru }).replace('.', ''),
  );
  const right = picks.map((offset) =>
    format(addDays(start, offset + Math.max(1, Math.floor(totalDays / 6))), 'LLL', {
      locale: ru,
    }).replace('.', ''),
  );
  return { left, right };
}
