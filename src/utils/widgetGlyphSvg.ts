import { SPLIT_STAR_ICON_ID, type EventGlyph } from '@/utils/eventGlyphs';

const OUTER_STAR =
  'M 12.000 2.000 L 14.361 9.265 L 22.000 9.265 L 15.820 13.756 L 18.180 21.021 L 12.000 16.531 L 5.820 21.021 L 8.180 13.756 L 2.000 9.265 L 9.639 9.265 Z';
const HOLLOW_STAR = `${OUTER_STAR} M 10.820 10.890 L 7.000 10.890 L 10.090 13.135 L 8.910 16.768 L 12.000 14.523 L 15.090 16.768 L 13.910 13.135 L 17.000 10.890 L 13.180 10.890 L 12.000 7.257 Z`;
const HEART =
  'M 12 21 C 3 14 1 8 6 4.5 C 9 2.5 12 4 12 7 C 12 4 15 2.5 18 4.5 C 23 8 21 14 12 21 Z';
const HOME =
  'M 4 11 L 12 4 L 20 11 L 20 20 L 14 20 L 14 14 L 10 14 L 10 20 L 4 20 Z';
const FLAG = 'M 5 3 L 5 21 M 5 4 L 18 8 L 5 12';
const CALENDAR =
  'M 5 6 H 19 V 20 H 5 Z M 5 10 H 19 M 9 3 V 7 M 15 3 V 7';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function svg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${body}</svg>`;
}

function iconSvg(name: string, color: string): string {
  switch (name) {
    case 'star':
      return svg(`<path d="${OUTER_STAR}" fill="${color}"/>`);
    case 'star-outline':
      return svg(
        `<path d="${HOLLOW_STAR}" fill="${color}" fill-rule="evenodd"/>`,
      );
    case 'heart':
      return svg(`<path d="${HEART}" fill="${color}"/>`);
    case 'heart-o':
    case 'heart-outline':
      return svg(`<path d="${HEART}" fill="none" stroke="${color}" stroke-width="1.6"/>`);
    case 'circle':
      return svg(`<circle cx="12" cy="12" r="8" fill="${color}"/>`);
    case 'home-outline':
      return svg(`<path d="${HOME}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>`);
    case 'flag-variant':
      return svg(
        `<path d="${FLAG}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`,
      );
    case 'calendar-outline':
      return svg(
        `<path d="${CALENDAR}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>`,
      );
    default:
      return svg(`<path d="${OUTER_STAR}" fill="${color}"/>`);
  }
}

export function buildEventGlyphSvg(glyph: EventGlyph | null | undefined, fallbackColor: string): string {
  if (!glyph) {
    return '';
  }
  const color = glyph.color ?? fallbackColor;

  if (glyph.type === 'label') {
    const text = escapeXml(glyph.text.slice(0, 3));
    return svg(
      `<text x="12" y="16" text-anchor="middle" font-size="11" fill="${color}">${text}</text>`,
    );
  }

  if (glyph.type === 'custom' && glyph.id === SPLIT_STAR_ICON_ID) {
    return svg(
      [
        '<defs>',
        '<clipPath id="wgSplitTop"><rect x="0" y="0" width="24" height="10.88"/></clipPath>',
        '<clipPath id="wgSplitBottom"><rect x="0" y="12.65" width="24" height="11.35"/></clipPath>',
        '</defs>',
        `<path d="${HOLLOW_STAR}" fill="${color}" fill-rule="evenodd" clip-path="url(#wgSplitTop)"/>`,
        `<path d="${HOLLOW_STAR}" fill="${color}" fill-rule="evenodd" clip-path="url(#wgSplitBottom)"/>`,
      ].join(''),
    );
  }

  if (glyph.type === 'icon') {
    return iconSvg(glyph.name, color);
  }

  return svg(`<path d="${OUTER_STAR}" fill="${color}"/>`);
}
