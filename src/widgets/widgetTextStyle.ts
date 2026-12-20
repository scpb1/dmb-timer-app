import { typography } from '@/theme/typography';
import { WIDGET_PHOTO_TEXT_SHADOW, widgetInk } from '@/utils/widgetInk';
import type { NativeWidgetColors } from '@/utils/widgetStudio';

export function nativeWidgetTextStyle(
  colors: Pick<NativeWidgetColors, 'text' | 'muted'>,
  onPhoto: boolean,
  role: 'text' | 'muted',
) {
  const ink = widgetInk(colors, onPhoto);
  return {
    color: ink[role],
    ...(onPhoto ? WIDGET_PHOTO_TEXT_SHADOW : {}),
  };
}

export const widgetFont = {
  display: typography.fontFamily.display,
  sans: typography.fontFamily.sans,
  sansBold: typography.fontFamily.sansBold,
} as const;
