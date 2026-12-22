import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import type { WidgetPreviewSize, WidgetTimerKind } from '@/types/widgets';
import { WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import {
  WIDGET_PADDING,
  circularGraphicSize,
  linearWidgetMetrics,
  scaleWidgetPx,
  widgetContentScale,
} from '@/utils/widgetLayout';
import { WIDGET_EMPTY_LABEL, WIDGET_EMPTY_PRIMARY, WIDGET_EMPTY_TIMER } from '@/utils/widgetInk';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';
import { nativeWidgetTextStyle, widgetFont } from '@/widgets/widgetTextStyle';

export interface NativeTimerWidgetProps {
  kind: WidgetTimerKind;
  width: number;
  height: number;
  primary: string;
  /** «завтра» — обычный жирный шрифт, не цифровой */
  primaryUsesTextFont?: boolean;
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
  layoutSize?: WidgetPreviewSize;
  themeId?: string | null;
  cardBorder?: NativeWidgetColors['overlayBorder'];
}

function timerDesignSize(kind: WidgetTimerKind, layoutSize?: WidgetPreviewSize) {
  if (kind === 'linear') {
    return { width: WIDGET_SIZE_DP.strip.width, height: 73 };
  }
  if (kind === 'dotGrid') {
    return WIDGET_SIZE_DP[layoutSize ?? 'wide'];
  }
  return WIDGET_SIZE_DP.small;
}

export function TimerWidget(props: NativeTimerWidgetProps) {
  return (
    <WidgetFace
      imageUri={props.backgroundImageUri}
      dim={props.backgroundDim}
      width={props.width}
      height={props.height}
      borderColor={props.cardBorder ?? props.overlayBorder}
      themeId={props.themeId}
    >
      <TimerWidgetBody {...props} />
    </WidgetFace>
  );
}

function TimerWidgetBody({
  kind,
  width,
  height,
  primary,
  primaryUsesTextFont = false,
  label,
  secondary,
  graphicSvg,
  upcomingName,
  upcomingCountdown,
  text,
  muted,
  overlayBorder,
  backgroundImageUri,
  layoutSize,
}: NativeTimerWidgetProps) {
  const onPhoto = Boolean(backgroundImageUri);
  const ink = nativeWidgetTextStyle({ text, muted }, onPhoto, 'text');
  const dim = nativeWidgetTextStyle({ text, muted }, onPhoto, 'muted');
  const scale = widgetContentScale(width, height, timerDesignSize(kind, layoutSize));
  const empty =
    (primary === WIDGET_EMPTY_PRIMARY || primary === `${WIDGET_EMPTY_PRIMARY}%`) &&
    (label === WIDGET_EMPTY_LABEL || label === '');

  if (empty) {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          justifyContent: 'center',
          alignItems: 'center',
          padding: scaleWidgetPx(WIDGET_PADDING.circular, scale),
        }}
      >
        <TextWidget
          text={WIDGET_EMPTY_TIMER}
          allowFontScaling={false}
          style={{
            fontSize: 14,
            fontFamily: widgetFont.sans,
            textAlign: 'center',
            ...dim,
          }}
        />
      </FlexWidget>
    );
  }

  if (kind === 'circular') {
    const pad = scaleWidgetPx(WIDGET_PADDING.circular, scale);
    const size = circularGraphicSize(width, height, pad);
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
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
              padding: Math.round(size * 0.16),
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
                fontSize: Math.max(16, Math.round(size * (primaryUsesTextFont ? 0.14 : 0.2))),
                fontFamily: primaryUsesTextFont ? widgetFont.sansBold : widgetFont.display,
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
                marginTop: 0,
                ...dim,
              }}
            />
          </FlexWidget>
        </OverlapWidget>
      </FlexWidget>
    );
  }

  if (kind === 'linear') {
    const metrics = linearWidgetMetrics(width, height);
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: metrics.pad,
        }}
      >
        {graphicSvg ? (
          <SvgWidget
            svg={graphicSvg}
            style={{ width: metrics.barWidth, height: metrics.barHeight }}
          />
        ) : null}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: metrics.gap,
          }}
        >
          <TextWidget
            text={primary}
            allowFontScaling={false}
            style={{
              fontSize: primaryUsesTextFont ? Math.max(16, metrics.numberSize - 4) : metrics.numberSize,
              fontFamily: primaryUsesTextFont ? widgetFont.sansBold : widgetFont.display,
              ...ink,
            }}
          />
          {label && !primary.includes('%') ? (
            <TextWidget
              text={label}
              allowFontScaling={false}
              style={{
                fontSize: metrics.unitSize,
                fontFamily: widgetFont.sans,
                marginLeft: 4,
                ...dim,
              }}
            />
          ) : null}
        </FlexWidget>
      </FlexWidget>
    );
  }

  if (kind === 'dotGrid') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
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
  const innerPad = Math.max(1, Math.round(side * 0.07));
  const primarySize = Math.max(16, Math.round(side * 0.19));
  const glyphSize = Math.max(20, Math.round(side * 0.1));
  const frameInk = ink.color ?? overlayBorder;
  const showUpcoming = Boolean(graphicSvg || upcomingName);

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        padding: framePad,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <FlexWidget
        style={{
          height: side,
          width: side,
          borderColor: frameInk,
          borderWidth: 1,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: innerPad,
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
              fontSize: primaryUsesTextFont ? Math.round(primarySize * 0.72) : primarySize,
              fontFamily: primaryUsesTextFont ? widgetFont.sansBold : widgetFont.display,
              textAlign: 'center',
              ...ink,
            }}
          />
          <TextWidget
            text={label}
            allowFontScaling={false}
            style={{
              fontSize: 10,
              fontFamily: widgetFont.sans,
              textAlign: 'center',
              marginTop: 0,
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
                  fontSize: 12,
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
                  fontSize: 10,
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
