import { progressEmptyColor, progressFillColor } from '@/components/timer/progressSegmentColors';
import { getColorTheme } from '@/theme/themes';
import type { DotGridCellShape, ProgressBarMode } from '@/types/timer';
import type { WidgetPreviewSize } from '@/types/widgets';
import { withAlpha } from '@/utils/color';
import { fitWidgetDotGridLayout } from '@/utils/timerCalculations';
import { WIDGET_PADDING, scaleWidgetPx, widgetContentScale } from '@/utils/widgetLayout';
import { WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import type { NativeWidgetColors } from '@/utils/widgetStudio';

const LINEAR_SEGMENT_GAP = 2;
const LINEAR_MIN_SEGMENT_WIDTH = 1.5;
const DOT_GRID_SVG_CACHE = new Map<string, string>();
const DOT_GRID_SVG_CACHE_LIMIT = 24;

function linearSegmentGap(segmentCount: number, trackWidth: number): number {
  if (segmentCount <= 1) {
    return 0;
  }
  const available = trackWidth - segmentCount * LINEAR_MIN_SEGMENT_WIDTH;
  if (available <= 0) {
    return 0;
  }
  return Math.min(LINEAR_SEGMENT_GAP, available / (segmentCount - 1));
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

function emptyTrackColor(
  colors: NativeWidgetColors,
  themeId: string | null | undefined,
  onPhoto: boolean,
): string {
  const colorTheme = getColorTheme(themeId ?? null);
  return progressEmptyColor(colors.overlayMuted, colors.muted, colorTheme.scheme, onPhoto);
}

/** Кольцо без текста: цифры рисует TextWidget, иначе AndroidSVG подменяет шрифт. */
export function buildCircularRingSvg(
  segmentCount: number,
  filledCount: number,
  colors: NativeWidgetColors,
  onPhoto = false,
  renderSize = 200,
): string {
  const count = Math.max(1, segmentCount);
  const filled = Math.min(count, Math.max(0, filledCount));
  const size = 280;
  const center = size / 2;
  const outerRadius = center - 8;
  const innerRadius = outerRadius - 32;
  const angleStep = 360 / count;
  const gapAngle = Math.min(1.4, angleStep * 0.22);
  const segmentSpan = angleStep - gapAngle;
  const empty = onPhoto ? 'rgba(242, 240, 236, 0.30)' : 'rgba(167, 154, 138, 0.35)';
  const filledColor = onPhoto ? '#F2F0EC' : colors.accent;
  const pixelSize = Math.max(48, Math.round(renderSize));

  const paths = Array.from({ length: count }, (_, index) => {
    const segmentCenter = index * angleStep + angleStep / 2;
    const startAngle = segmentCenter - segmentSpan / 2;
    const endAngle = segmentCenter + segmentSpan / 2;
    const d = describeSegmentPath(center, center, innerRadius, outerRadius, startAngle, endAngle);
    const fill = index < filled ? filledColor : empty;
    return `<path d="${d}" fill="${fill}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${size} ${size}">${paths}</svg>`;
}

export function buildLinearBarSvg(
  segmentCount: number,
  filledCount: number,
  colors: NativeWidgetColors,
  themeId?: string | null,
  barWidth = 320,
  onPhoto = false,
  barHeight = 28,
): string {
  // Проценты и дни дают 100 долей — как линейный таймер в приложении.
  const count = Math.max(1, segmentCount);
  const filled = Math.min(count, Math.max(0, filledCount));
  const width = Math.max(1, Math.round(barWidth));
  const height = Math.max(1, Math.round(barHeight));
  const gap = linearSegmentGap(count, width);
  const segmentWidth = (width - gap * (count - 1)) / count;
  const empty = emptyTrackColor(colors, themeId, onPhoto);
  const filledColor = progressFillColor(colors.accent, onPhoto);

  const rects = Array.from({ length: count }, (_, index) => {
    const x = index * (segmentWidth + gap);
    const fill = index < filled ? filledColor : empty;
    return `<rect x="${x.toFixed(2)}" y="0" width="${segmentWidth.toFixed(2)}" height="${height}" fill="${fill}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rects}</svg>`;
}

const STAR_POINTS: readonly (readonly [number, number])[] = [
  [12, 2],
  [14.361, 9.265],
  [22, 9.265],
  [15.82, 13.756],
  [18.18, 21.021],
  [12, 16.531],
  [5.82, 21.021],
  [8.18, 13.756],
  [2, 9.265],
  [9.639, 9.265],
];

function starPath(cx: number, cy: number, size: number): string {
  const scale = size / 24;
  const x = cx - size / 2;
  const y = cy - size / 2;
  const commands = STAR_POINTS.map(([px, py], index) => {
    const command = index === 0 ? 'M' : 'L';
    return `${command} ${(x + px * scale).toFixed(2)} ${(y + py * scale).toFixed(2)}`;
  });
  return `${commands.join(' ')} Z`;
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
  viewport?: { width: number; height: number },
  onPhoto = false,
): string {
  const total = totalUnits ?? segmentCount;
  const count = Math.max(1, total);
  const filled = Math.min(count, Math.max(0, filledCount));
  const cacheKey = [
    count,
    filled,
    cellShape,
    colors.accent,
    colors.muted,
    layoutSize,
    mode,
    viewport?.width ?? '',
    viewport?.height ?? '',
    onPhoto ? 'photo' : 'theme',
  ].join('|');
  const cached = DOT_GRID_SVG_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }
  const emptyStroke = onPhoto ? 'rgba(242, 240, 236, 0.45)' : withAlpha(colors.muted, 0.45);
  const filledColor = onPhoto ? '#F2F0EC' : colors.accent;
  const finalStroke = onPhoto ? '#F2F0EC' : colors.accent;
  const frame = viewport ?? WIDGET_SIZE_DP[layoutSize];
  const design = WIDGET_SIZE_DP[layoutSize];
  const pad = scaleWidgetPx(WIDGET_PADDING.dotGrid, widgetContentScale(frame.width, frame.height, design));
  const innerWidth = Math.max(1, frame.width - pad * 2);
  const innerHeight = Math.max(1, frame.height - pad * 2);
  const { columns, cellSize: cell, gap } = fitWidgetDotGridLayout(
    innerWidth,
    innerHeight,
    count,
    mode,
  );
  const gridWidth = columns * cell + Math.max(0, columns - 1) * gap;
  const rows = Math.ceil(count / columns);
  const gridHeight = rows * cell + Math.max(0, rows - 1) * gap;
  const offsetX = (frame.width - gridWidth) / 2;
  const offsetY = (frame.height - gridHeight) / 2;

  const cells = Array.from({ length: count }, (_, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const cx = offsetX + col * (cell + gap) + cell / 2;
    const cy = offsetY + row * (cell + gap) + cell / 2;
    const isFilled = index < filled;
    const isFinal = index === count - 1;

    if (cellShape === 'heart' || cellShape === 'star') {
      const markSize = cellShape === 'heart' ? Math.max(cell, cell * 1.08) : cell;
      const path =
        cellShape === 'heart' ? heartPath(cx, cy, markSize) : starPath(cx, cy, markSize);
      if (isFilled) {
        return `<path d="${path}" fill="${filledColor}"/>`;
      }
      const stroke = isFinal ? finalStroke : emptyStroke;
      return `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
    }

    if (isFilled) {
      return `<circle cx="${cx}" cy="${cy}" r="${cell / 2 - 0.5}" fill="${filledColor}"/>`;
    }
    const stroke = isFinal ? finalStroke : emptyStroke;
    return `<circle cx="${cx}" cy="${cy}" r="${cell / 2 - 0.5}" fill="none" stroke="${stroke}" stroke-width="1"/>`;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}" viewBox="0 0 ${frame.width} ${frame.height}">${cells}</svg>`;
  if (DOT_GRID_SVG_CACHE.size >= DOT_GRID_SVG_CACHE_LIMIT) {
    const first = DOT_GRID_SVG_CACHE.keys().next().value;
    if (first) {
      DOT_GRID_SVG_CACHE.delete(first);
    }
  }
  DOT_GRID_SVG_CACHE.set(cacheKey, svg);
  return svg;
}
