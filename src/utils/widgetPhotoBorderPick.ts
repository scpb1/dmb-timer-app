import type { WidgetColor } from '@/utils/widgetStudio';

export const WIDGET_PHOTO_BORDER_LIGHT = 'rgba(242, 240, 236, 0.88)';
export const WIDGET_PHOTO_BORDER_DARK = 'rgba(62, 54, 48, 0.62)';

function relativeLuminance(r: number, g: number, b: number): number {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrastRatio(a: number, b: number): number {
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Выбирает светлую или тёмную рамку по среднему цвету края кадра. */
export function pickWidgetPhotoBorderColor(
  r: number,
  g: number,
  b: number,
  variance = 0,
): WidgetColor {
  const edge = relativeLuminance(r, g, b);
  const light = relativeLuminance(242, 240, 236);
  const dark = relativeLuminance(62, 54, 48);
  if (variance > 1800) {
    return contrastRatio(edge, light) >= contrastRatio(edge, dark)
      ? WIDGET_PHOTO_BORDER_LIGHT
      : WIDGET_PHOTO_BORDER_DARK;
  }
  return edge < 0.45 ? WIDGET_PHOTO_BORDER_LIGHT : WIDGET_PHOTO_BORDER_DARK;
}
