import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import type { WidgetPreviewSize } from '@/types/widgets';
import { WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import {
  WIDGET_GLYPH_SIZE,
  WIDGET_GLYPH_SIZE_SMALL,
  WIDGET_PADDING,
  scaleWidgetPx,
  widgetContentScale,
  widgetStripContentScale,
} from '@/utils/widgetLayout';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';
import { nativeWidgetTextStyle, widgetFont } from '@/widgets/widgetTextStyle';

export interface NativeHolidayWidgetProps {
  layoutSize: WidgetPreviewSize;
  width: number;
  height: number;
  name: string;
  daysUntil: string;
  dateLabel: string;
  graphicSvg: string;
  background: NativeWidgetColors['background'];
  text: NativeWidgetColors['text'];
  muted: NativeWidgetColors['muted'];
  accent: NativeWidgetColors['accent'];
  overlayFill: NativeWidgetColors['overlayFill'];
  overlayBorder: NativeWidgetColors['overlayBorder'];
  overlayMuted: NativeWidgetColors['overlayMuted'];
  backgroundImageUri?: string | null;
  backgroundDim?: number;
  themeId?: string | null;
  cardBorder?: NativeWidgetColors['overlayBorder'];
}

export function HolidayWidget(props: NativeHolidayWidgetProps) {
  return (
    <WidgetFace
      imageUri={props.backgroundImageUri}
      dim={props.backgroundDim}
      width={props.width}
      height={props.height}
      borderColor={props.cardBorder ?? props.overlayBorder}
      themeId={props.themeId}
    >
      <HolidayWidgetBody {...props} />
    </WidgetFace>
  );
}

function HolidayWidgetBody({
  layoutSize,
  width,
  height,
  name,
  daysUntil,
  dateLabel,
  graphicSvg,
  text,
  muted,
  backgroundImageUri,
}: NativeHolidayWidgetProps) {
  const onPhoto = Boolean(backgroundImageUri);
  const ink = nativeWidgetTextStyle({ text, muted }, onPhoto, 'text');
  const dim = nativeWidgetTextStyle({ text, muted }, onPhoto, 'muted');
  const compact = layoutSize === 'small';
  const scale = compact
    ? widgetContentScale(width, height, WIDGET_SIZE_DP.small)
    : widgetStripContentScale(width, height);

  if (compact) {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: scaleWidgetPx(WIDGET_PADDING.holidaySmall, scale),
        }}
      >
        <TextWidget
          text={name}
          allowFontScaling={false}
          truncate="END"
          maxLines={2}
          style={{
            fontSize: scaleWidgetPx(13, scale),
            fontFamily: widgetFont.sansBold,
            textAlign: 'center',
            marginBottom: scaleWidgetPx(6, scale),
            ...ink,
          }}
        />
        {graphicSvg ? (
          <SvgWidget
            svg={graphicSvg}
            style={{
              width: scaleWidgetPx(WIDGET_GLYPH_SIZE_SMALL, scale),
              height: scaleWidgetPx(WIDGET_GLYPH_SIZE_SMALL, scale),
              marginBottom: scaleWidgetPx(6, scale),
            }}
          />
        ) : null}
        <TextWidget
          text={dateLabel}
          allowFontScaling={false}
          truncate="END"
          maxLines={1}
          style={{
            fontSize: scaleWidgetPx(11, scale),
            fontFamily: widgetFont.sans,
            textAlign: 'center',
            ...dim,
          }}
        />
        {daysUntil ? (
          <TextWidget
            text={daysUntil}
            allowFontScaling={false}
            truncate="END"
            maxLines={1}
            style={{
              fontSize: scaleWidgetPx(10, scale),
              fontFamily: widgetFont.sans,
              textAlign: 'center',
              marginTop: scaleWidgetPx(4, scale),
              ...dim,
            }}
          />
        ) : null}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        padding: scaleWidgetPx(WIDGET_PADDING.holiday, scale),
      }}
    >
      {graphicSvg ? (
        <SvgWidget
          svg={graphicSvg}
          style={{
            width: scaleWidgetPx(WIDGET_GLYPH_SIZE, scale),
            height: scaleWidgetPx(WIDGET_GLYPH_SIZE, scale),
            marginRight: scaleWidgetPx(12, scale),
          }}
        />
      ) : null}
      <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
        <TextWidget
          text={name}
          allowFontScaling={false}
          truncate="END"
          maxLines={2}
          style={{
            fontSize: scaleWidgetPx(14, scale),
            fontFamily: widgetFont.sansBold,
            ...ink,
          }}
        />
        <TextWidget
          text={dateLabel}
          allowFontScaling={false}
          truncate="END"
          maxLines={1}
          style={{
            fontSize: scaleWidgetPx(12, scale),
            fontFamily: widgetFont.sans,
            marginTop: scaleWidgetPx(2, scale),
            ...dim,
          }}
        />
        {daysUntil ? (
          <TextWidget
            text={daysUntil}
            allowFontScaling={false}
            truncate="END"
            maxLines={1}
            style={{
              fontSize: scaleWidgetPx(10, scale),
              fontFamily: widgetFont.sans,
              marginTop: scaleWidgetPx(2, scale),
              ...dim,
            }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
