import { defaultDraft } from '@/utils/widgetDraft';
import {
  bindWidgetInstance,
  consumePendingPin,
  dropPendingPin,
  enqueuePendingPin,
  freezeWidgetInstance,
  parseWidgetInstanceStore,
  PENDING_PIN_TTL_MS,
  pruneExpiredPending,
} from '@/utils/widgetInstanceStore';

describe('widgetInstanceStore pending', () => {
  it('заменяет pending того же провайдера последним черновиком', () => {
    const first = defaultDraft('circular');
    const second = { ...defaultDraft('circular'), colorChoice: 'linen' as const };
    let store = enqueuePendingPin({ instances: {}, pending: [] }, 'TimerCircular', first, 1000);
    store = enqueuePendingPin(store, 'TimerCircular', second, 2000);
    expect(store.pending).toHaveLength(1);
    const consumed = consumePendingPin(store, 'TimerCircular', 2000);
    expect(consumed.draft?.colorChoice).toBe('linen');
    expect(consumed.store.pending).toHaveLength(0);
  });

  it('не ставит просроченный pending', () => {
    const store = enqueuePendingPin(
      { instances: {}, pending: [] },
      'TimerCircular',
      defaultDraft('circular'),
      1000,
    );
    const consumed = consumePendingPin(store, 'TimerCircular', 1000 + PENDING_PIN_TTL_MS + 1);
    expect(consumed.draft).toBeNull();
    expect(consumed.store.pending).toHaveLength(0);
  });

  it('pruneExpiredPending не трогает свежие записи', () => {
    const store = enqueuePendingPin(
      { instances: {}, pending: [] },
      'TimerFrame',
      defaultDraft('frame'),
      5000,
    );
    expect(pruneExpiredPending(store, 5000).pending).toHaveLength(1);
  });

  it('dropPendingPin снимает очередь провайдера', () => {
    let store = enqueuePendingPin({ instances: {}, pending: [] }, 'TimerLinear', defaultDraft('linear'), 1);
    store = dropPendingPin(store, 'TimerLinear', 1);
    expect(store.pending).toHaveLength(0);
  });
});

describe('bindWidgetInstance', () => {
  it('после сорвавшегося save повторный ADDED снова берёт pending, а не дефолт', () => {
    const custom = { ...defaultDraft('circular'), colorChoice: 'linen' as const };
    const disk = enqueuePendingPin({ instances: {}, pending: [] }, 'TimerCircular', custom, 10);
    const firstTry = bindWidgetInstance(disk, {
      widgetId: 7,
      widgetName: 'TimerCircular',
      consumePending: true,
      fallback: defaultDraft('circular'),
      now: 10,
    });
    expect(firstTry.draft.colorChoice).toBe('linen');
    expect(firstTry.store.instances['7']?.draft.colorChoice).toBe('linen');

    const retryAfterFailedSave = bindWidgetInstance(disk, {
      widgetId: 7,
      widgetName: 'TimerCircular',
      consumePending: true,
      fallback: defaultDraft('circular'),
      now: 10,
    });
    expect(retryAfterFailedSave.draft.colorChoice).toBe('linen');
    expect(retryAfterFailedSave.draft.colorChoice).not.toBe(defaultDraft('circular').colorChoice);
  });

  it('UPDATE без инстанса не снимает pending', () => {
    const custom = { ...defaultDraft('circular'), colorChoice: 'linen' as const };
    const disk = enqueuePendingPin({ instances: {}, pending: [] }, 'TimerCircular', custom, 10);
    const updated = bindWidgetInstance(disk, {
      widgetId: 7,
      widgetName: 'TimerCircular',
      consumePending: false,
      fallback: defaultDraft('circular'),
      now: 10,
    });
    expect(updated.draft.colorChoice).toBe('app');
    expect(disk.pending).toHaveLength(1);
  });

  it('повторный freeze того же widgetId не меняет черновик', () => {
    const first = freezeWidgetInstance(
      { instances: {}, pending: [] },
      3,
      'HolidayWidget',
      defaultDraft('holiday'),
      1,
    );
    const second = freezeWidgetInstance(
      first,
      3,
      'HolidayWidget',
      { ...defaultDraft('holiday'), colorChoice: 'linen' },
      2,
    );
    expect(second.instances['3']?.draft.colorChoice).toBe('app');
  });
});

describe('parseWidgetInstanceStore', () => {
  it('битый JSON снимка не превращается в пустое хранилище', () => {
    expect(() => parseWidgetInstanceStore('{')).toThrow('widget-instance-store-corrupt');
  });
});
