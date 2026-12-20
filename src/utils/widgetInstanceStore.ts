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
): WidgetInstanceStore {
  return {
    ...store,
    pending: [...store.pending, { widgetName, draft: { ...draft }, at: Date.now() }],
  };
}

export function consumePendingPin(
  store: WidgetInstanceStore,
  widgetName: string,
): { store: WidgetInstanceStore; draft: WidgetDraft | null } {
  const index = store.pending.findIndex((item) => item.widgetName === widgetName);
  if (index < 0) {
    return { store, draft: null };
  }
  const pending = store.pending.slice();
  const [taken] = pending.splice(index, 1);
  return {
    store: { ...store, pending },
    draft: taken?.draft ?? null,
  };
}

export function freezeWidgetInstance(
  store: WidgetInstanceStore,
  widgetId: number,
  widgetName: HomeWidgetName,
  draft: WidgetDraft,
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
        draft: { ...draft, size: sizeForHomeWidget(widgetName) },
        frozenAt: Date.now(),
      },
    },
  };
}

export function removeWidgetInstance(store: WidgetInstanceStore, widgetId: number): WidgetInstanceStore {
  const instances = { ...store.instances };
  delete instances[String(widgetId)];
  return { ...store, instances };
}
