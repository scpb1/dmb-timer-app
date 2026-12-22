export const WIDGET_PADDING = {
  circular: 12,
  linear: 12,
  dotGrid: 6,
  frame: 12,
  holidaySmall: 12,
  holiday: 12,
  stats: 12,
} as const;

/** Высота полосы в каталоге при сетке 320: стол 40 dp масштабирует содержимое от неё. */
export const WIDGET_STRIP_PREVIEW_HEIGHT = 73;

export const WIDGET_LINEAR_BAR_HEIGHT = 24;
export const WIDGET_LINEAR_SVG_HEIGHT = 28;
export const WIDGET_GLYPH_SIZE_SMALL = 22;
export const WIDGET_GLYPH_SIZE = 30;
export const WIDGET_FRAME_GLYPH_SIZE = 24;
export const WIDGET_IMAGE_MAX_DP = 512;

export function circularGraphicSize(
  width: number,
  height: number,
  padding: number = WIDGET_PADDING.circular,
): number {
  return Math.max(48, Math.round(Math.min(width, height) - padding * 2));
}

/** Масштаб содержимого: на размере превью равен 1, на другой плитке стола растёт вместе с ней. */
export function widgetStripContentScale(width: number, height: number): number {
  return widgetContentScale(width, height, {
    width: 250,
    height: WIDGET_STRIP_PREVIEW_HEIGHT,
  });
}

export function widgetContentScale(
  width: number,
  height: number,
  design: { width: number; height: number },
): number {
  const scale = Math.min(width / Math.max(1, design.width), height / Math.max(1, design.height));
  if (!Number.isFinite(scale) || scale <= 0) {
    return 1;
  }
  return scale;
}

export function scaleWidgetPx(value: number, scale: number): number {
  if (value === 0) {
    return 0;
  }
  return Math.max(1, Math.round(value * scale));
}

export function widgetImageDp(width: number, height: number): { width: number; height: number } {
  const maxSide = Math.max(width, height, 1);
  const scale = maxSide > WIDGET_IMAGE_MAX_DP ? WIDGET_IMAGE_MAX_DP / maxSide : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export interface LinearWidgetMetrics {
  pad: number;
  barWidth: number;
  barHeight: number;
  gap: number;
  numberSize: number;
  unitSize: number;
}

export interface StatsWidgetMetrics {
  pad: number;
  columnPad: number;
  titleSize: number;
  titleGap: number;
  valueSize: number;
  unitSize: number;
  unitGap: number;
  detailSize: number;
  detailTop: number;
  detailGap: number;
}

/** Счётчики: заголовок, число, единица и детализация должны поместиться в плитку стола. */
export function statsWidgetMetrics(
  _width: number,
  height: number,
  layout: 'wide' | 'tall' | 'solo',
): StatsWidgetMetrics {
  const compact = height <= 120 || layout === 'solo' || (layout === 'wide' && height <= 130);
  if (compact) {
    return {
      pad: 6,
      columnPad: 2,
      titleSize: 9,
      titleGap: 2,
      valueSize: layout === 'solo' ? 24 : 22,
      unitSize: 9,
      unitGap: 1,
      detailSize: 8,
      detailTop: 3,
      detailGap: 0,
    };
  }
  return {
    pad: 8,
    columnPad: 4,
    titleSize: 11,
    titleGap: 6,
    valueSize: layout === 'tall' ? 28 : 30,
    unitSize: 11,
    unitGap: 2,
    detailSize: 10,
    detailTop: 8,
    detailGap: 1,
  };
}

/** Линейный таймер: одинаковое поле со всех сторон, полоска на всю внутреннюю ширину. */
export function linearWidgetMetrics(width: number, height: number): LinearWidgetMetrics {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const pad = Math.max(4, Math.min(8, Math.round(Math.min(safeWidth, safeHeight) * 0.12)));
  const innerHeight = Math.max(1, safeHeight - pad * 2);
  const numberSize = Math.max(11, Math.min(22, Math.round(innerHeight * 0.42)));
  const unitSize = Math.max(10, numberSize - 4);
  const gap = innerHeight >= 36 ? 4 : 2;
  const maxBar = safeHeight >= 60 ? 22 : 16;
  const barHeight = Math.max(8, Math.min(maxBar, innerHeight - numberSize - gap));
  return {
    pad,
    barWidth: Math.max(1, safeWidth - pad * 2),
    barHeight,
    gap,
    numberSize,
    unitSize,
  };
}
