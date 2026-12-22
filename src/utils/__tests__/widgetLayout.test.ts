import { WIDGET_SIZE_DP, inferWidgetPreviewSize } from '@/utils/widgetDraft';
import {
  circularGraphicSize,
  linearWidgetMetrics,
  scaleWidgetPx,
  statsWidgetMetrics,
  widgetContentScale,
} from '@/utils/widgetLayout';

describe('widgetLayout', () => {
  it('на размере превью не меняет пиксели макета', () => {
    expect(widgetContentScale(110, 110, WIDGET_SIZE_DP.small)).toBe(1);
    expect(scaleWidgetPx(8, 1)).toBe(8);
    expect(scaleWidgetPx(22, 1)).toBe(22);
    expect(circularGraphicSize(110, 110)).toBe(86);
  });

  it('на большей плитке стола масштабирует содержимое как превью', () => {
    const scale = widgetContentScale(165, 165, WIDGET_SIZE_DP.small);
    expect(scale).toBe(1.5);
    expect(scaleWidgetPx(8, scale)).toBe(12);
    expect(scaleWidgetPx(22, scale)).toBe(33);
  });

  it('полоску лаунчера выше 40dp всё ещё считает полоской', () => {
    expect(inferWidgetPreviewSize(250, 40)).toBe('strip');
    expect(inferWidgetPreviewSize(250, 80)).toBe('strip');
  });

  it('линейный таймер на плитке 40dp оставляет место числу и тянет полоску на всю ширину', () => {
    const metrics = linearWidgetMetrics(250, 40);
    expect(metrics.pad).toBeGreaterThanOrEqual(4);
    expect(metrics.barWidth).toBe(250 - metrics.pad * 2);
    expect(metrics.pad * 2 + metrics.barHeight + metrics.gap + metrics.numberSize).toBeLessThanOrEqual(40);
    expect(metrics.numberSize).toBeGreaterThanOrEqual(11);
  });

  it('счётчик 4×2 вмещает заголовок, число, единицу и три строки детализации', () => {
    const metrics = statsWidgetMetrics(250, 110, 'wide');
    expect(metrics.valueSize).toBe(22);
    const stack =
      metrics.titleSize +
      metrics.titleGap +
      metrics.valueSize +
      metrics.unitGap +
      metrics.unitSize +
      metrics.detailTop +
      metrics.detailSize * 3 +
      metrics.detailGap * 2;
    expect(metrics.pad * 2 + metrics.columnPad * 2 + stack).toBeLessThanOrEqual(110);
  });

  it('одинарный счётчик оставляет крупное число дней и уменьшает подписи', () => {
    const metrics = statsWidgetMetrics(110, 110, 'solo');
    expect(metrics.valueSize).toBe(24);
    expect(metrics.titleSize).toBe(9);
    expect(metrics.unitSize).toBe(9);
    expect(metrics.detailSize).toBe(8);
  });
});
