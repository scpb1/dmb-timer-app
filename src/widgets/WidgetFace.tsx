import type { ReactElement, ReactNode } from 'react';
import { FlexWidget, ImageWidget, OverlapWidget, type ImageWidgetSource } from 'react-native-android-widget';

import { getBackgroundScrimColor } from '@/utils/timerBackground';
import type { WidgetColor } from '@/utils/widgetStudio';

/** Фото под содержимым виджета. Без файла остаётся обычная заливка. */
export function WidgetFace({
  imageUri,
  dim,
  children,
}: {
  imageUri?: string | null;
  dim?: number;
  children: ReactNode;
}) {
  if (!imageUri?.startsWith('file://')) {
    // react-native-android-widget требует корневой виджет, Fragment ломает отрисовку.
    return children as ReactElement;
  }

  const scrim = getBackgroundScrimColor(dim ?? 32) as WidgetColor;

  return (
    <OverlapWidget style={{ width: 'match_parent', height: 'match_parent' }}>
      <ImageWidget
        image={imageUri as ImageWidgetSource}
        imageWidth={360}
        imageHeight={360}
        style={{ width: 'match_parent', height: 'match_parent' }}
      />
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          backgroundColor: scrim,
        }}
      >
        {children}
      </FlexWidget>
    </OverlapWidget>
  );
}
