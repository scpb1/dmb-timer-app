import { nativeThemeColors } from '@/utils/widgetStudio';
import { buildCircularRingSvg, buildDotGridSvg, buildLinearBarSvg } from '@/utils/widgetGraphics';
import { buildEventGlyphSvg } from '@/utils/widgetGlyphSvg';
import { buildWidgetCardBackgroundSvg } from '@/utils/widgetFaceSvg';
import { EVENT_ICON_CATALOG, getEventGlyph, getHolidayGlyph, SPLIT_STAR_ICON_ID } from '@/utils/eventGlyphs';
import { upcomingItemGlyph } from '@/utils/timerUpcoming';
import { WIDGET_SAMPLE_HOLIDAY } from '@/utils/widgetSample';
import { getColorTheme } from '@/theme/themes';

const colors = nativeThemeColors('linen');

describe('widgetGraphics', () => {
  it('кольцо не кладёт текст внутрь SVG', () => {
    const svg = buildCircularRingSvg(12, 4, colors);
    expect(svg).toContain('<path');
    expect(svg).not.toContain('<text');
    expect(svg).toContain('viewBox="0 0 280 280"');
  });

  it('кольцо рисует все доли срока, как превью в приложении', () => {
    const svg = buildCircularRingSvg(365, 100, colors);
    expect(svg.match(/<path /g)?.length).toBe(365);
  });

  it('карточка стола повторяет градиент темы', () => {
    const linen = getColorTheme('linen');
    const svg = buildWidgetCardBackgroundSvg('linen', 110, 110);
    expect(svg).toContain(linen.colors.background.start);
    expect(svg).toContain(linen.colors.background.mid);
    expect(svg).toContain(linen.colors.background.end);
    expect(svg).toContain('wgCardSheen');
  });

  it('линейная полоса масштабируется по ширине плитки', () => {
    const svg = buildLinearBarSvg(10, 3, colors, 'linen', 180, false, 12);
    expect(svg).toContain('width="180"');
    expect(svg).toContain('height="12"');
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

  it('сетка дней рисует звёзды контуром и заливкой', () => {
    const svg = buildDotGridSvg(12, 4, 'star', colors, 'linen', 'wide', 'days', 12);
    expect(svg.match(/<path /g)?.length).toBe(12);
    expect(svg).not.toContain('<circle');
    expect(svg.match(/fill="none"/g)?.length).toBe(8);
  });

  it('сетка дней на 2×2 и 2×4 держит холст плитки', () => {
    const small = buildDotGridSvg(365, 100, 'heart', colors, 'linen', 'small', 'days', 365);
    const tall = buildDotGridSvg(365, 100, 'heart', colors, 'linen', 'tall', 'days', 365);
    expect(small).toContain('width="110"');
    expect(small).toContain('height="110"');
    expect(small.match(/<path /g)?.length).toBe(365);
    expect(tall).toContain('width="110"');
    expect(tall).toContain('height="250"');
    expect(tall.match(/<path /g)?.length).toBe(365);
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

  it('рисует сохранённую иконку события, а не запасную звезду', () => {
    const treeEvent = {
      id: 'custom-tree',
      name: 'Новый год',
      date: new Date(2027, 0, 1),
      dateFormat: 'date' as const,
      icon: 'pine-tree',
      isCustom: true,
      isPast: false,
    };
    const cakeEvent = {
      ...treeEvent,
      id: 'custom-cake',
      icon: 'cake-variant',
    };
    const tree = buildEventGlyphSvg(upcomingItemGlyph({ kind: 'event', event: treeEvent }), '#111111');
    const cake = buildEventGlyphSvg(upcomingItemGlyph({ kind: 'event', event: cakeEvent }), '#111111');
    const star = buildEventGlyphSvg({ type: 'icon', name: 'star' }, '#111111');
    expect(getEventGlyph(treeEvent)).toEqual({ type: 'icon', name: 'pine-tree' });
    expect(tree).toContain('M10,21V18H3L8,13H5L10,8H7L12,3');
    expect(tree).not.toBe(star);
    expect(cake).not.toBe(star);
    expect(cake).not.toBe(tree);
  });

  it('пример виджета события берёт иконку с карточки Нового года', () => {
    expect(getHolidayGlyph(WIDGET_SAMPLE_HOLIDAY)).toEqual({
      type: 'icon',
      name: 'pine-tree',
    });
  });

  it('у иконок каталога свой рисунок, а не запасная звезда', () => {
    const star = buildEventGlyphSvg({ type: 'icon', name: 'star' }, '#111111');
    for (const item of EVENT_ICON_CATALOG) {
      if (item.name === 'star' || item.name === SPLIT_STAR_ICON_ID) {
        continue;
      }
      const svg = buildEventGlyphSvg({ type: 'icon', name: item.name }, '#111111');
      expect(svg).not.toBe(star);
    }
  });
});
