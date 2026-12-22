import type { HomeWidgetName, WidgetDraft } from '@/types/widgets';
import {
  catalogIdForHomeWidget,
  defaultDraft,
  parseWidgetDraft,
} from '@/utils/widgetDraft';
import { isHomeWidgetName, sizeForHomeWidget } from '@/utils/widgetShape';

export interface WidgetInstanceRecord {
  widgetId: number;
  widgetName: HomeWidgetName;
  draft: WidgetDraft;
  frozenAt: number;
}

export interface WidgetPendingPin {
  widgetName: HomeWidgetName;
  draft: WidgetDraft;
  at: number;
}

export interface WidgetInstanceStore {
  instances: Record<string, WidgetInstanceRecord>;
  pending: WidgetPendingPin[];
}

export const EMPTY_WIDGET_INSTANCE_STORE: WidgetInstanceStore = { instances: {}, pending: [] };

/** Отмена лаунчера не снимает pending — запись старше этого срока не ставится на плитку. */
export const PENDING_PIN_TTL_MS = 5 * 60 * 1000;

function canonicalDraft(widgetName: HomeWidgetName, draft: WidgetDraft): WidgetDraft {
  const catalogId = catalogIdForHomeWidget(widgetName) ?? 'circular';
  return parseWidgetDraft(draft, defaultDraft(catalogId));
}

export function pruneExpiredPending(
  store: WidgetInstanceStore,
  now = Date.now(),
): WidgetInstanceStore {
  const pending = store.pending.filter((item) => now - item.at < PENDING_PIN_TTL_MS);
  if (pending.length === store.pending.length) {
    return store;
  }
  return { ...store, pending };
}

export function parseWidgetInstanceStore(raw: string | null): WidgetInstanceStore {
  if (!raw) {
    return { instances: {}, pending: [] };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<WidgetInstanceStore>;
    const instances: Record<string, WidgetInstanceRecord> = {};
    if (parsed.instances && typeof parsed.instances === 'object') {
      for (const [key, value] of Object.entries(parsed.instances)) {
        const record = parseInstanceRecord(value);
        if (record) {
          instances[key] = record;
        }
      }
    }
    const pending = Array.isArray(parsed.pending)
      ? parsed.pending
          .map((item) => parsePendingPin(item))
          .filter((item): item is WidgetPendingPin => item != null)
      : [];
    return { instances, pending };
  } catch {
    throw new Error('widget-instance-store-corrupt');
  }
}

function parseInstanceRecord(raw: unknown): WidgetInstanceRecord | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const source = raw as Partial<WidgetInstanceRecord>;
  if (typeof source.widgetId !== 'number' || !Number.isFinite(source.widgetId)) {
    return null;
  }
  if (typeof source.widgetName !== 'string' || !isHomeWidgetName(source.widgetName)) {
    return null;
  }
  const catalogId = catalogIdForHomeWidget(source.widgetName) ?? 'circular';
  const draft = parseWidgetDraft(source.draft, defaultDraft(catalogId));
  return {
    widgetId: source.widgetId,
    widgetName: source.widgetName,
    draft: { ...draft, size: sizeForHomeWidget(source.widgetName) },
    frozenAt: typeof source.frozenAt === 'number' && Number.isFinite(source.frozenAt) ? source.frozenAt : 0,
  };
}

function parsePendingPin(raw: unknown): WidgetPendingPin | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const source = raw as Partial<WidgetPendingPin>;
  if (typeof source.widgetName !== 'string' || !isHomeWidgetName(source.widgetName)) {
    return null;
  }
  const catalogId = catalogIdForHomeWidget(source.widgetName) ?? 'circular';
  return {
    widgetName: source.widgetName,
    draft: parseWidgetDraft(source.draft, defaultDraft(catalogId)),
    at: typeof source.at === 'number' && Number.isFinite(source.at) ? source.at : 0,
  };
}

export function serializeWidgetInstanceStore(store: WidgetInstanceStore): string {
  return JSON.stringify(store);
}

export function instanceDraftForWidget(
  store: WidgetInstanceStore,
  widgetId: number,
): WidgetDraft | null {
  return store.instances[String(widgetId)]?.draft ?? null;
}

export function widgetInstanceUris(store: WidgetInstanceStore): string[] {
  const uris = [
    ...Object.values(store.instances).map((record) => record.draft.backgroundImageUri),
    ...store.pending.map((item) => item.draft.backgroundImageUri),
  ];
  return uris.filter((uri): uri is string => Boolean(uri));
}

export function enqueuePendingPin(
  store: WidgetInstanceStore,
  widgetName: HomeWidgetName,
  draft: WidgetDraft,
  now = Date.now(),
): WidgetInstanceStore {
  const pruned = pruneExpiredPending(store, now);
  const pending = pruned.pending.filter((item) => item.widgetName !== widgetName);
  return {
    ...pruned,
    pending: [...pending, { widgetName, draft: canonicalDraft(widgetName, draft), at: now }],
  };
}

export function dropPendingPin(
  store: WidgetInstanceStore,
  widgetName: HomeWidgetName,
  now = Date.now(),
): WidgetInstanceStore {
  const pruned = pruneExpiredPending(store, now);
  const pending = pruned.pending.filter((item) => item.widgetName !== widgetName);
  if (pending.length === pruned.pending.length) {
    return pruned;
  }
  return { ...pruned, pending };
}

export function consumePendingPin(
  store: WidgetInstanceStore,
  widgetName: string,
  now = Date.now(),
): { store: WidgetInstanceStore; draft: WidgetDraft | null } {
  const pruned = pruneExpiredPending(store, now);
  let index = -1;
  for (let cursor = pruned.pending.length - 1; cursor >= 0; cursor -= 1) {
    if (pruned.pending[cursor]?.widgetName === widgetName) {
      index = cursor;
      break;
    }
  }
  if (index < 0) {
    return { store: pruned, draft: null };
  }
  const pending = pruned.pending.slice();
  const [taken] = pending.splice(index, 1);
  return {
    store: { ...pruned, pending },
    draft: taken?.draft ?? null,
  };
}

export function freezeWidgetInstance(
  store: WidgetInstanceStore,
  widgetId: number,
  widgetName: HomeWidgetName,
  draft: WidgetDraft,
  now = Date.now(),
): WidgetInstanceStore {
  if (store.instances[String(widgetId)]) {
    return store;
  }
  return {
    ...store,
    instances: {
      ...store.instances,
      [String(widgetId)]: {
        widgetId,
        widgetName,
        draft: { ...canonicalDraft(widgetName, draft), size: sizeForHomeWidget(widgetName) },
        frozenAt: now,
      },
    },
  };
}

export function removeWidgetInstance(store: WidgetInstanceStore, widgetId: number): WidgetInstanceStore {
  const instances = { ...store.instances };
  delete instances[String(widgetId)];
  return { ...store, instances };
}

/** Consume pending (если ADDED) и freeze. Без записи: если save сорвался, исходный store на диске не меняется. */
export function bindWidgetInstance(
  store: WidgetInstanceStore,
  options: {
    widgetId: number;
    widgetName: string;
    consumePending: boolean;
    fallback: WidgetDraft;
    now?: number;
  },
): { store: WidgetInstanceStore; draft: WidgetDraft } {
  const existing = instanceDraftForWidget(store, options.widgetId);
  if (existing) {
    return { store, draft: existing };
  }

  let next = store;
  let draft: WidgetDraft | null = null;
  if (options.consumePending) {
    const consumed = consumePendingPin(next, options.widgetName, options.now);
    next = consumed.store;
    draft = consumed.draft;
  }
  if (!draft) {
    draft = options.fallback;
  }
  if (!isHomeWidgetName(options.widgetName)) {
    return { store: next, draft };
  }
  next = freezeWidgetInstance(next, options.widgetId, options.widgetName, draft, options.now);
  return { store: next, draft: instanceDraftForWidget(next, options.widgetId) ?? draft };
}
