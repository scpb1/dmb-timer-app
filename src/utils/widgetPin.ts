import { requireOptionalNativeModule } from 'expo-modules-core';

import { isHomeWidgetName } from '@/utils/widgetShape';

type WidgetPinNative = {
  requestPin(widgetName: string, widthDp: number, heightDp: number): Promise<boolean>;
};

export type WidgetPinResult = 'pinned' | 'unsupported' | 'unavailable';

const ALLOWED_SIZES = new Set(['110x110', '250x40', '250x110', '110x250']);

/** Просит лаунчер поставить виджет. `unavailable` — в сборке ещё нет нативного модуля. */
export async function requestPinWidget(
  widgetName: string,
  widthDp: number,
  heightDp: number,
): Promise<WidgetPinResult> {
  if (!isHomeWidgetName(widgetName)) {
    return 'unsupported';
  }
  if (!ALLOWED_SIZES.has(`${Math.round(widthDp)}x${Math.round(heightDp)}`)) {
    return 'unsupported';
  }
  const native = requireOptionalNativeModule<WidgetPinNative>('WidgetPin');
  if (!native) {
    return 'unavailable';
  }
  const pinned = await native.requestPin(widgetName, widthDp, heightDp);
  return pinned ? 'pinned' : 'unsupported';
}
