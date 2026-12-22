import { requireOptionalNativeModule } from 'expo-modules-core';

type WidgetPinNative = {
  requestPin(widgetName: string, widthDp: number, heightDp: number): Promise<boolean>;
};

export type WidgetPinResult = 'pinned' | 'unsupported' | 'unavailable';

/** Просит лаунчер поставить виджет. `unavailable` — в сборке ещё нет нативного модуля. */
export async function requestPinWidget(
  widgetName: string,
  widthDp: number,
  heightDp: number,
): Promise<WidgetPinResult> {
  const native = requireOptionalNativeModule<WidgetPinNative>('WidgetPin');
  if (!native) {
    return 'unavailable';
  }
  const pinned = await native.requestPin(widgetName, widthDp, heightDp);
  return pinned ? 'pinned' : 'unsupported';
}
