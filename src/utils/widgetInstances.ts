import { CONFIG_KEYS } from '@/types/config';
import { getConfig, getConfigs, getConfigsReadOnly, setConfig, setConfigIsolated } from '@/services/database';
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
  EMPTY_WIDGET_INSTANCE_STORE,
  enqueuePendingPin,
  freezeWidgetInstance,
  instanceDraftForWidget,
  parseWidgetInstanceStore,
  removeWidgetInstance,
  serializeWidgetInstanceStore,
  widgetInstanceUris,
} from '@/utils/widgetInstanceStore';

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
