import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import type { WidgetTimerKind } from '@/types/widgets';
import { inferWidgetPreviewSize, WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import {
  WIDGET_FRAME_GLYPH_SIZE,
  WIDGET_LINEAR_SVG_HEIGHT,
  WIDGET_PADDING,
  circularGraphicSize,
  scaleWidgetPx,
  widgetContentScale,
} from '@/utils/widgetLayout';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';
import { nativeWidgetTextStyle, widgetFont } from '@/widgets/widgetTextStyle';

export interface NativeTimerWidgetProps {
  kind: WidgetTimerKind;
  width: number;
  height: number;
  primary: string;
  label: string;
  secondary: string | null;
  graphicSvg: string;
  upcomingName?: string | null;
  upcomingCountdown?: string | null;
  background: NativeWidgetColors['background'];
  text: NativeWidgetColors['text'];
  muted: NativeWidgetColors['muted'];
  accent: NativeWidgetColors['accent'];
  overlayFill: NativeWidgetColors['overlayFill'];
  overlayBorder: NativeWidgetColors['overlayBorder'];
  overlayMuted: NativeWidgetColors['overlayMuted'];
  backgroundImageUri?: string | null;
  backgroundDim?: number;
}

function timerDesignSize(kind: WidgetTimerKind, width: number, height: number) {
  if (kind === 'linear') {
    return WIDGET_SIZE_DP.strip;
  }
  if (kind === 'dotGrid') {
    return WIDGET_SIZE_DP[inferWidgetPreviewSize(width, height)];
  }
  return WIDGET_SIZE_DP.small;
}

export function TimerWidget(props: NativeTimerWidgetProps) {
  const background = props.backgroundImageUri ? 'rgba(0, 0, 0, 0)' : props.background;
  const squareDotGrid =
    props.kind === 'dotGrid' && inferWidgetPreviewSize(props.width, props.height) === 'small';
  if (props.kind === 'circular' || props.kind === 'frame' || squareDotGrid) {
    const side = Math.max(1, Math.min(props.width, props.height));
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
        <WidgetFace
          imageUri={props.backgroundImageUri}
          dim={props.backgroundDim}
          width={side}
          height={side}
          exactSize
        >
          <TimerWidgetBody {...props} width={side} height={side} background={background} />
        </WidgetFace>
      </FlexWidget>
    );
  }
  return (
    <WidgetFace
      imageUri={props.backgroundImageUri}
      dim={props.backgroundDim}
      width={props.width}
      height={props.height}
    >
      <TimerWidgetBody {...props} background={background} />
    </WidgetFace>
  );
}

function TimerWidgetBody({
  kind,
  width,
  height,
  primary,
  label,
  secondary,
  graphicSvg,
  upcomingName,
  upcomingCountdown,
  background,
  text,
  muted,
  overlayBorder,
  backgroundImageUri,
}: NativeTimerWidgetProps) {
  const onPhoto = Boolean(backgroundImageUri);
  const ink = nativeWidgetTextStyle({ text, muted }, onPhoto, 'text');
  const dim = nativeWidgetTextStyle({ text, muted }, onPhoto, 'muted');
  const scale = widgetContentScale(width, height, timerDesignSize(kind, width, height));

  if (kind === 'circular') {
    const pad = scaleWidgetPx(WIDGET_PADDING.circular, scale);
    const size = circularGraphicSize(width, height, pad);
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          justifyContent: 'center',
          alignItems: 'center',
          padding: pad,
        }}
      >
        <OverlapWidget style={{ width: size, height: size }}>
          {graphicSvg ? (
            <SvgWidget svg={graphicSvg} style={{ width: size, height: size }} />
          ) : null}
          <FlexWidget
            style={{
              width: size,
              height: size,
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              padding: Math.round(size * 0.18),
            }}
          >
            {secondary ? (
              <TextWidget
                text={secondary}
                allowFontScaling={false}
                style={{
                  fontSize: Math.max(9, Math.round(size * 0.07)),
                  fontFamily: widgetFont.sans,
                  textAlign: 'center',
                  ...dim,
                }}
              />
            ) : null}
            <TextWidget
              text={primary}
              allowFontScaling={false}
              truncate="END"
              maxLines={1}
              style={{
                fontSize: Math.max(16, Math.round(size * 0.2)),
                fontFamily: widgetFont.display,
                textAlign: 'center',
                ...ink,
              }}
            />
            <TextWidget
              text={label}
              allowFontScaling={false}
              style={{
                fontSize: Math.max(9, Math.round(size * 0.08)),
                fontFamily: widgetFont.sans,
                textAlign: 'center',
                marginTop: scaleWidgetPx(2, scale),
                ...dim,
              }}
            />
          </FlexWidget>
        </OverlapWidget>
      </FlexWidget>
    );
  }

  if (kind === 'linear') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          flexDirection: 'column',
          alignItems: 'center',
          padding: scaleWidgetPx(WIDGET_PADDING.linear, scale),
        }}
      >
        <FlexWidget style={{ flex: 1 }} />
        {graphicSvg ? (
          <SvgWidget
            svg={graphicSvg}
            style={{ width: 'match_parent', height: scaleWidgetPx(WIDGET_LINEAR_SVG_HEIGHT, scale) }}
          />
        ) : null}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: scaleWidgetPx(6, scale),
          }}
        >
          <TextWidget
            text={primary}
            allowFontScaling={false}
            style={{
              fontSize: scaleWidgetPx(22, scale),
              fontFamily: widgetFont.display,
              ...ink,
            }}
          />
          {label && !primary.includes('%') ? (
            <TextWidget
              text={label}
              allowFontScaling={false}
              style={{
                fontSize: scaleWidgetPx(13, scale),
                fontFamily: widgetFont.sans,
                marginLeft: scaleWidgetPx(5, scale),
                ...dim,
              }}
            />
          ) : null}
        </FlexWidget>
        <FlexWidget style={{ flex: 1 }} />
      </FlexWidget>
    );
  }

  if (kind === 'dotGrid') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {graphicSvg ? (
          <SvgWidget svg={graphicSvg} style={{ width, height }} />
        ) : null}
      </FlexWidget>
    );
  }

  const framePad = scaleWidgetPx(WIDGET_PADDING.frame, scale);
  const side = Math.max(scaleWidgetPx(48, scale), Math.min(width, height) - framePad * 2);
  const primarySize = Math.max(scaleWidgetPx(22, scale), Math.round(side * 0.22));
  const glyphSize = scaleWidgetPx(WIDGET_FRAME_GLYPH_SIZE, scale);
  const frameInk = ink.color ?? overlayBorder;
  const showUpcoming = Boolean(graphicSvg || upcomingName);

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: background,
        padding: framePad,
      }}
    >
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          borderColor: frameInk,
          borderWidth: 1,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: scaleWidgetPx(10, scale),
        }}
      >
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <TextWidget
            text={primary}
            allowFontScaling={false}
            truncate="END"
            maxLines={1}
            style={{
              fontSize: primarySize,
              fontFamily: widgetFont.display,
              textAlign: 'center',
              ...ink,
            }}
          />
          <TextWidget
            text={label}
            allowFontScaling={false}
            style={{
              fontSize: scaleWidgetPx(10, scale),
              fontFamily: widgetFont.sans,
              textAlign: 'center',
              marginTop: scaleWidgetPx(2, scale),
              ...dim,
            }}
          />
        </FlexWidget>
        {showUpcoming ? (
          <FlexWidget style={{ alignItems: 'center', width: 'match_parent' }}>
            <FlexWidget
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                width: 'match_parent',
                marginBottom: scaleWidgetPx(4, scale),
              }}
            >
              <FlexWidget style={{ flex: 1, height: 1, backgroundColor: frameInk }} />
              {graphicSvg ? (
                <SvgWidget
                  svg={graphicSvg}
                  style={{
                    width: glyphSize,
                    height: glyphSize,
                    marginHorizontal: scaleWidgetPx(6, scale),
                  }}
                />
              ) : null}
              <FlexWidget style={{ flex: 1, height: 1, backgroundColor: frameInk }} />
            </FlexWidget>
            {upcomingName ? (
              <TextWidget
                text={upcomingName}
                allowFontScaling={false}
                truncate="END"
                maxLines={2}
                style={{
                  fontSize: scaleWidgetPx(11, scale),
                  fontFamily: widgetFont.sansBold,
                  textAlign: 'center',
                  ...ink,
                }}
              />
            ) : null}
            {upcomingCountdown ? (
              <TextWidget
                text={upcomingCountdown}
                allowFontScaling={false}
                truncate="END"
                maxLines={1}
                style={{
                  fontSize: scaleWidgetPx(10, scale),
                  fontFamily: widgetFont.sans,
                  textAlign: 'center',
                  marginTop: scaleWidgetPx(2, scale),
                  ...dim,
                }}
              />
            ) : null}
          </FlexWidget>
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
