import { CONFIG_KEYS } from '@/types/config';
import { getConfig, getConfigs, getConfigsReadOnly, setConfig, setConfigIsolated } from '@/services/database';
import { withSqliteBusyRetry } from '@/services/database/queue';
import {
  parseWidgetInstanceStore,
  serializeWidgetInstanceStore,
  type WidgetInstanceStore,
} from '@/utils/widgetInstanceStore';

export type {
  WidgetInstanceRecord,
  WidgetInstanceStore,
  WidgetPendingPin,
} from '@/utils/widgetInstanceStore';
export {
  consumePendingPin,
  bindWidgetInstance,
  dropPendingPin,
  EMPTY_WIDGET_INSTANCE_STORE,
  enqueuePendingPin,
  freezeWidgetInstance,
  instanceDraftForWidget,
  parseWidgetInstanceStore,
  PENDING_PIN_TTL_MS,
  pruneExpiredPending,
  removeWidgetInstance,
  serializeWidgetInstanceStore,
  widgetInstanceUris,
} from '@/utils/widgetInstanceStore';

let instanceWriteChain: Promise<unknown> = Promise.resolve();

function enqueueInstanceWrite<T>(work: () => Promise<T>): Promise<T> {
  const next = instanceWriteChain.then(work, work);
  instanceWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function loadWidgetInstanceStore(options?: {
  readOnly?: boolean;
}): Promise<WidgetInstanceStore> {
  if (options?.readOnly) {
    const values = await getConfigsReadOnly([CONFIG_KEYS.WIDGET_INSTANCE_DATA]);
    return parseWidgetInstanceStore(values[CONFIG_KEYS.WIDGET_INSTANCE_DATA]);
  }
  try {
    const values = await getConfigs([CONFIG_KEYS.WIDGET_INSTANCE_DATA]);
    return parseWidgetInstanceStore(values[CONFIG_KEYS.WIDGET_INSTANCE_DATA]);
  } catch (error) {
    if (error instanceof Error && error.message === 'widget-instance-store-corrupt') {
      throw error;
    }
    const raw = await getConfig(CONFIG_KEYS.WIDGET_INSTANCE_DATA);
    return parseWidgetInstanceStore(raw);
  }
}

export async function saveWidgetInstanceStore(
  store: WidgetInstanceStore,
  options?: { isolated?: boolean },
): Promise<void> {
  const raw = serializeWidgetInstanceStore(store);
  if (options?.isolated) {
    await setConfigIsolated(CONFIG_KEYS.WIDGET_INSTANCE_DATA, raw);
    return;
  }
  try {
    await setConfig(CONFIG_KEYS.WIDGET_INSTANCE_DATA, raw);
  } catch {
    await setConfigIsolated(CONFIG_KEYS.WIDGET_INSTANCE_DATA, raw);
  }
}

/** Load-modify-write с очередью процесса и retry при SQLITE_BUSY. */
export async function mutateWidgetInstanceStore<T>(
  fn: (store: WidgetInstanceStore) => { store: WidgetInstanceStore; result: T },
  options?: { isolated?: boolean },
): Promise<T> {
  return enqueueInstanceWrite(() =>
    withSqliteBusyRetry(async () => {
      const store = await loadWidgetInstanceStore({ readOnly: options?.isolated });
      const { store: next, result } = fn(store);
      if (next !== store) {
        await saveWidgetInstanceStore(next, { isolated: options?.isolated });
      }
      return result;
    }),
  );
}
