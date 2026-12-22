import type { ReactNode } from 'react';
import {
  FlexWidget,
  ImageWidget,
  OverlapWidget,
  SvgWidget,
  type ImageWidgetSource,
} from 'react-native-android-widget';

import { getColorTheme } from '@/theme/themes';
import { getBackgroundScrimColor } from '@/utils/timerBackground';
import { sanitizeWidgetBackgroundUri } from '@/utils/widgetDraft';
import { buildWidgetCardBackgroundSvg } from '@/utils/widgetFaceSvg';
import { widgetImageDp } from '@/utils/widgetLayout';
import type { WidgetColor } from '@/utils/widgetStudio';

const CARD_RADIUS = 4;

/** Карточка стола: градиент темы, рамка и скругление как у превью в приложении. */
export function WidgetFace({
  imageUri,
  dim,
  width,
  height,
  borderColor,
  themeId,
  children,
}: {
  imageUri?: string | null;
  dim?: number;
  width: number;
  height: number;
  borderColor?: WidgetColor;
  themeId?: string | null;
  children: ReactNode;
}) {
  const uri = sanitizeWidgetBackgroundUri(imageUri);
  const box = { width: 'match_parent' as const, height: 'match_parent' as const };
  const chrome = {
    ...box,
    borderRadius: CARD_RADIUS,
    borderWidth: 1,
    borderColor:
      borderColor ?? (getColorTheme(themeId).colors.overlay.border as WidgetColor),
    overflow: 'hidden' as const,
  };

  if (!uri?.startsWith('file://')) {
    const fallback = getColorTheme(themeId).colors.background.start as WidgetColor;
    return (
      <OverlapWidget clickAction="OPEN_APP" style={{ ...chrome, backgroundColor: fallback }}>
        <SvgWidget svg={buildWidgetCardBackgroundSvg(themeId, width, height)} style={box} />
        <FlexWidget style={box}>{children}</FlexWidget>
      </OverlapWidget>
    );
  }

  const scrim = getBackgroundScrimColor(dim ?? 32) as WidgetColor;
  const imageSize = widgetImageDp(width, height);

  return (
    <OverlapWidget clickAction="OPEN_APP" style={chrome}>
      <ImageWidget
        image={uri as ImageWidgetSource}
        imageWidth={imageSize.width}
        imageHeight={imageSize.height}
        radius={CARD_RADIUS}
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
