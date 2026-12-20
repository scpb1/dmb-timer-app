import { WIDGET_SIZE_DP, inferWidgetPreviewSize } from '@/utils/widgetDraft';
import {
  circularGraphicSize,
  scaleWidgetPx,
  widgetContentScale,
} from '@/utils/widgetLayout';

describe('widgetLayout', () => {
  it('на размере превью не меняет пиксели макета', () => {
    expect(widgetContentScale(110, 110, WIDGET_SIZE_DP.small)).toBe(1);
    expect(scaleWidgetPx(8, 1)).toBe(8);
    expect(scaleWidgetPx(22, 1)).toBe(22);
    expect(circularGraphicSize(110, 110)).toBe(94);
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
});
