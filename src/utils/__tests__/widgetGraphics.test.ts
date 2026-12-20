import { nativeThemeColors } from '@/utils/widgetStudio';
import { buildCircularRingSvg, buildDotGridSvg, buildLinearBarSvg } from '@/utils/widgetGraphics';
import { buildEventGlyphSvg } from '@/utils/widgetGlyphSvg';
import { SPLIT_STAR_ICON_ID } from '@/utils/eventGlyphs';

const colors = nativeThemeColors('linen');

describe('widgetGraphics', () => {
  it('кольцо не кладёт текст внутрь SVG', () => {
    const svg = buildCircularRingSvg(12, 4, colors, 'linen');
    expect(svg).toContain('<path');
    expect(svg).not.toContain('<text');
  });

  it('линейная полоса масштабируется по ширине плитки', () => {
    const svg = buildLinearBarSvg(10, 3, colors, 'linen', 180);
    expect(svg).toContain('width="180"');
  });

  it('линейная полоса рисует все доли процента', () => {
    const svg = buildLinearBarSvg(100, 54, colors, 'linen', 226);
    expect(svg.match(/<rect /g)?.length).toBe(100);
  });

  it('сетка дней рисует все единицы и холст размером плитки', () => {
    const svg = buildDotGridSvg(365, 100, 'heart', colors, 'linen', 'wide', 'days', 365, {
      width: 250,
      height: 110,
    });
    expect(svg).toContain('width="250"');
    expect(svg).toContain('height="110"');
    expect(svg.match(/<path /g)?.length).toBe(365);
  });
});

describe('widgetGlyphSvg', () => {
  it('рисует звезду штамп и круг', () => {
    expect(
      buildEventGlyphSvg({ type: 'custom', id: SPLIT_STAR_ICON_ID }, '#111111'),
    ).toContain('clipPath');
    expect(buildEventGlyphSvg({ type: 'icon', name: 'circle', color: '#C44536' }, '#000')).toContain(
      'circle',
    );
  });
});
