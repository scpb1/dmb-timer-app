import type { NativeWidgetColors } from '@/utils/widgetStudio';

export const WIDGET_PHOTO_TEXT = '#F2F0EC';
export const WIDGET_PHOTO_MUTED = 'rgba(242, 240, 236, 0.88)';
export const WIDGET_EMPTY_PRIMARY = '—';
export const WIDGET_EMPTY_LABEL = 'нет дат';
export const WIDGET_EMPTY_TIMER = 'Нет дат таймера';
export const WIDGET_EMPTY_HOLIDAY = 'Нет событий';

export function widgetInk(
  colors: Pick<NativeWidgetColors, 'text' | 'muted'>,
  onPhoto: boolean,
): { text: NativeWidgetColors['text']; muted: NativeWidgetColors['muted'] } {
  if (!onPhoto) {
    return { text: colors.text, muted: colors.muted };
  }
  return { text: WIDGET_PHOTO_TEXT, muted: WIDGET_PHOTO_MUTED };
}

export const WIDGET_PHOTO_TEXT_SHADOW = {
  textShadowColor: 'rgba(0, 0, 0, 0.48)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
} as const;
