import type { ReactNode } from 'react';
import { FlexWidget, ImageWidget, OverlapWidget, type ImageWidgetSource } from 'react-native-android-widget';

import { getBackgroundScrimColor } from '@/utils/timerBackground';
import { normalizeWidgetImageUri } from '@/utils/widgetBackgroundCrop';
import { widgetImageDp } from '@/utils/widgetLayout';
import type { WidgetColor } from '@/utils/widgetStudio';

/** Фото под содержимым виджета. Без файла остаётся обычная заливка. */
export function WidgetFace({
  imageUri,
  dim,
  width,
  height,
  exactSize = false,
  children,
}: {
  imageUri?: string | null;
  dim?: number;
  width: number;
  height: number;
  /** Квадратная плитка внутри прямоугольной ячейки лаунчера. */
  exactSize?: boolean;
  children: ReactNode;
}) {
  const uri = normalizeWidgetImageUri(imageUri);
  const box = exactSize
    ? { width, height }
    : { width: 'match_parent' as const, height: 'match_parent' as const };
  if (!uri?.startsWith('file://')) {
    // react-native-android-widget требует корневой виджет, Fragment ломает отрисовку.
    return (
      <FlexWidget clickAction="OPEN_APP" style={box}>
        {children}
      </FlexWidget>
    );
  }

  const scrim = getBackgroundScrimColor(dim ?? 32) as WidgetColor;
  const imageSize = widgetImageDp(width, height);

  return (
    <OverlapWidget clickAction="OPEN_APP" style={box}>
      <ImageWidget
        image={uri as ImageWidgetSource}
        imageWidth={imageSize.width}
        imageHeight={imageSize.height}
        style={box}
      />
      <FlexWidget
        style={{
          ...box,
          backgroundColor: scrim,
        }}
      >
        {children}
      </FlexWidget>
    </OverlapWidget>
  );
}
