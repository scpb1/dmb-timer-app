export const WIDGET_PADDING = {
  circular: 8,
  linear: 12,
  dotGrid: 12,
  frame: 12,
  holidaySmall: 10,
  holiday: 12,
  stats: 12,
} as const;

export const WIDGET_LINEAR_BAR_HEIGHT = 24;
export const WIDGET_LINEAR_SVG_HEIGHT = 28;
export const WIDGET_GLYPH_SIZE_SMALL = 32;
export const WIDGET_GLYPH_SIZE = 36;
export const WIDGET_FRAME_GLYPH_SIZE = 28;
export const WIDGET_IMAGE_MAX_DP = 512;

export function circularGraphicSize(
  width: number,
  height: number,
  padding: number = WIDGET_PADDING.circular,
): number {
  return Math.max(48, Math.round(Math.min(width, height) - padding * 2));
}

/** Масштаб содержимого: на размере превью равен 1, на другой плитке стола растёт вместе с ней. */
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
