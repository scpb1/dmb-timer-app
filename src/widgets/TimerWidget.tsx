import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { typography } from '@/theme/typography';
import type { WidgetTimerKind } from '@/types/widgets';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';

export interface NativeTimerWidgetProps {
  kind: WidgetTimerKind;
  primary: string;
  label: string;
  secondary: string | null;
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
}

export function TimerWidget(props: NativeTimerWidgetProps) {
  const background = props.backgroundImageUri ? 'rgba(0, 0, 0, 0)' : props.background;
  return (
    <WidgetFace imageUri={props.backgroundImageUri} dim={props.backgroundDim}>
      <TimerWidgetBody {...props} background={background} />
    </WidgetFace>
  );
}

function TimerWidgetBody({
  kind,
  primary,
  label,
  secondary,
  graphicSvg,
  background,
  text,
  muted,
  overlayBorder,
}: NativeTimerWidgetProps) {
  if (kind === 'circular') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 8,
        }}
      >
        {graphicSvg ? (
          <SvgWidget svg={graphicSvg} style={{ width: 180, height: 180 }} />
        ) : null}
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
          padding: 12,
        }}
      >
        <FlexWidget style={{ flex: 1 }} />
        {graphicSvg ? (
          <SvgWidget svg={graphicSvg} style={{ width: 'match_parent', height: 28 }} />
        ) : null}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: 6,
          }}
        >
          <TextWidget
            text={primary}
            style={{
              fontSize: 22,
              color: text,
              fontFamily: typography.fontFamily.display,
            }}
          />
          {label && !primary.includes('%') ? (
            <TextWidget
              text={label}
              style={{
                fontSize: 13,
                color: muted,
                fontFamily: typography.fontFamily.sans,
                marginLeft: 5,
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
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: 12,
        }}
      >
        {graphicSvg ? (
          <FlexWidget
            style={{
              width: 'match_parent',
              flex: 1,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <SvgWidget svg={graphicSvg} style={{ width: 'match_parent', height: 'wrap_content' }} />
          </FlexWidget>
        ) : null}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: background,
        padding: 12,
      }}
    >
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          borderColor: overlayBorder,
          borderWidth: 1,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
        }}
      >
        {secondary ? (
          <TextWidget
            text={secondary}
            style={{
              fontSize: 13,
              color: muted,
              fontFamily: typography.fontFamily.sans,
            }}
          />
        ) : null}
        <TextWidget
          text={primary}
          style={{
            fontSize: 42,
            color: text,
            fontFamily: typography.fontFamily.display,
            marginTop: 4,
          }}
        />
        <TextWidget
          text={label}
          style={{
            fontSize: 16,
            color: muted,
            fontFamily: typography.fontFamily.sans,
            marginTop: 4,
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}
