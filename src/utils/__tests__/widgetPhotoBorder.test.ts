import { pickWidgetPhotoBorderColor } from '@/utils/widgetPhotoBorderPick';

describe('widgetPhotoBorder', () => {
  it('на тёмном крае ставит светлую рамку', () => {
    expect(pickWidgetPhotoBorderColor(18, 22, 20)).toBe('rgba(242, 240, 236, 0.88)');
  });

  it('на светлом крае ставит тёмную рамку', () => {
    expect(pickWidgetPhotoBorderColor(236, 230, 214)).toBe('rgba(62, 54, 48, 0.62)');
  });

  it('на пёстром крае выбирает более контрастный вариант', () => {
    expect(pickWidgetPhotoBorderColor(90, 90, 90, 2400)).toBe('rgba(242, 240, 236, 0.88)');
  });
});
