import {
  consumePendingPin,
  enqueuePendingPin,
  freezeWidgetInstance,
  parseWidgetInstanceStore,
  removeWidgetInstance,
} from '@/utils/widgetInstanceStore';
import { defaultDraft } from '@/utils/widgetDraft';
import { cropFileName } from '@/utils/widgetCropName';
import { sanitizeWidgetBackgroundUri } from '@/utils/widgetDraft';
import { designSizeForHomeWidget, lockedDrawSize, sizeForHomeWidget } from '@/utils/widgetShape';

describe('widgetShape', () => {
  it('держит форму провайдера и масштабирует плитку целиком', () => {
    expect(sizeForHomeWidget('TimerDotGridSmall')).toBe('small');
    expect(designSizeForHomeWidget('TimerLinear')).toEqual({ width: 250, height: 40 });
    expect(lockedDrawSize({ width: 330, height: 200 }, { width: 110, height: 110 })).toEqual({
      width: 200,
      height: 200,
      scale: 200 / 110,
    });
  });
});

describe('widgetInstances', () => {
  it('замораживает черновик на widgetId и не берёт следующий pending чужого провайдера', () => {
    const first = defaultDraft('circular');
    const second = { ...defaultDraft('circular'), colorChoice: 'linen' as const };
    let store = enqueuePendingPin({ instances: {}, pending: [] }, 'TimerCircular', first);
    store = enqueuePendingPin(store, 'TimerFrame', defaultDraft('frame'));
    const consumed = consumePendingPin(store, 'TimerCircular');
    expect(consumed.draft?.catalogId).toBe('circular');
    store = freezeWidgetInstance(consumed.store, 17, 'TimerCircular', consumed.draft!);
    const frozenChoice = store.instances['17']?.draft.colorChoice;
    store = freezeWidgetInstance(store, 17, 'TimerCircular', second);
    expect(store.instances['17']?.draft.colorChoice).toBe(frozenChoice);
    expect(store.instances['17']?.draft.colorChoice).not.toBe('linen');
    store = removeWidgetInstance(store, 17);
    expect(store.instances['17']).toBeUndefined();
    expect(store.pending).toHaveLength(1);
  });

  it('читает снимок из JSON', () => {
    const draft = defaultDraft('holiday');
    const parsed = parseWidgetInstanceStore(
      JSON.stringify({
        instances: {
          '4': { widgetId: 4, widgetName: 'HolidayWidget', draft, frozenAt: 1 },
        },
        pending: [],
      }),
    );
    expect(parsed.instances['4']?.widgetName).toBe('HolidayWidget');
  });

  it('битый JSON снимка не превращается в пустое хранилище', () => {
    expect(() => parseWidgetInstanceStore('{')).toThrow('widget-instance-store-corrupt');
  });
});

describe('widget background safety', () => {
  it('принимает только файл из каталога фонов виджета', () => {
    expect(sanitizeWidgetBackgroundUri('https://example.com/a.jpg')).toBeNull();
    expect(sanitizeWidgetBackgroundUri('file:///data/user/0/app/files/widget-background/a.jpg')).toBe(
      'file:///data/user/0/app/files/widget-background/a.jpg',
    );
    expect(sanitizeWidgetBackgroundUri('file:///data/user/0/app/files/widget-background/../x.jpg')).toBeNull();
    expect(
      sanitizeWidgetBackgroundUri('file:///data/user/0/app/files/widget-background/%2e%2e/x.jpg'),
    ).toBeNull();
    expect(sanitizeWidgetBackgroundUri('file:///sdcard/widget-background/evil.jpg')).toBeNull();
    expect(
      sanitizeWidgetBackgroundUri(
        'file:///data/user/0/app/files/widget-background-sandbox/a.jpg',
      ),
    ).toBe('file:///data/user/0/app/files/widget-background-sandbox/a.jpg');
  });

  it('имя кропа стабильно и без короткого hash', () => {
    expect(cropFileName('a')).toBe(cropFileName('a'));
    expect(cropFileName('a')).not.toBe(cropFileName('b'));
    expect(cropFileName('a').startsWith('crop-')).toBe(true);
    expect(cropFileName('a').length).toBeGreaterThan(20);
  });
});