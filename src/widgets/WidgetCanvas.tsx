import type { ReactNode } from 'react';
import { FlexWidget } from 'react-native-android-widget';

import { lockedDrawSize } from '@/utils/widgetShape';

/** Держит форму виджета: ячейка лаунчера может быть больше, плитка масштабируется целиком. */
export function WidgetCanvas({
  cellWidth,
  cellHeight,
  designWidth,
  designHeight,
  children,
}: {
  cellWidth: number;
  cellHeight: number;
  designWidth: number;
  designHeight: number;
  children: ReactNode;
}) {
  const draw = lockedDrawSize(
    { width: cellWidth, height: cellHeight },
    { width: designWidth, height: designHeight },
  );

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        width: 'match_parent',
        height: 'match_parent',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <FlexWidget style={{ width: draw.width, height: draw.height }}>{children}</FlexWidget>
    </FlexWidget>
  );
}
