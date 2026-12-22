import { getColorTheme } from '@/theme/themes';

function svgColor(value: string): string {
  return value.replace(/"/g, '');
}

/** Фон карточки как ScreenBackground: три стопа темы и диагональный sheen. */
export function buildWidgetCardBackgroundSvg(
  themeId: string | null | undefined,
  width: number,
  height: number,
): string {
  const theme = getColorTheme(themeId);
  const { start, mid, end, sheen } = theme.colors.background;
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const sheenEndY = theme.scheme === 'dark' ? '100%' : '85%';
  const showSheen = sheen.startOpacity > 0 || sheen.midOpacity > 0 || sheen.endOpacity > 0;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    '<defs>',
    '<linearGradient id="wgCardBase" x1="0%" y1="0%" x2="0%" y2="100%">',
    `<stop offset="0%" stop-color="${svgColor(start)}"/>`,
    `<stop offset="50%" stop-color="${svgColor(mid)}"/>`,
    `<stop offset="100%" stop-color="${svgColor(end)}"/>`,
    '</linearGradient>',
    showSheen
      ? [
          `<linearGradient id="wgCardSheen" x1="100%" y1="0%" x2="0%" y2="${sheenEndY}">`,
          `<stop offset="0%" stop-color="${svgColor(sheen.start)}" stop-opacity="${sheen.startOpacity}"/>`,
          `<stop offset="50%" stop-color="${svgColor(sheen.mid)}" stop-opacity="${sheen.midOpacity}"/>`,
          `<stop offset="100%" stop-color="${svgColor(sheen.end)}" stop-opacity="${sheen.endOpacity}"/>`,
          '</linearGradient>',
        ].join('')
      : '',
    '</defs>',
    `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#wgCardBase)"/>`,
    showSheen ? `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#wgCardSheen)"/>` : '',
    '</svg>',
  ].join('');
}
