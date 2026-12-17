import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';

import { typography } from '@/theme/typography';
import type { WidgetPreviewSize } from '@/types/widgets';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';

export interface NativeHolidayWidgetProps {
  layoutSize: WidgetPreviewSize;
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
}

export function HolidayWidget(props: NativeHolidayWidgetProps) {
  const background = props.backgroundImageUri ? 'rgba(0, 0, 0, 0)' : props.background;
  return (
    <WidgetFace imageUri={props.backgroundImageUri} dim={props.backgroundDim}>
      <HolidayWidgetBody {...props} background={background} />
    </WidgetFace>
  );
}

function HolidayWidgetBody({
  layoutSize,
  name,
  daysUntil,
  dateLabel,
  graphicSvg,
  background,
  text,
  muted,
}: NativeHolidayWidgetProps) {
  if (layoutSize === 'small') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 10,
        }}
      >
        <TextWidget
          text={name}
          style={{
            fontSize: 13,
            color: text,
            fontFamily: typography.fontFamily.sans,
            marginBottom: 6,
          }}
        />
        {graphicSvg ? (
          <SvgWidget svg={graphicSvg} style={{ width: 32, height: 32, marginBottom: 6 }} />
        ) : null}
        <TextWidget
          text={dateLabel}
          style={{
            fontSize: 11,
            color: muted,
            fontFamily: typography.fontFamily.sans,
          }}
        />
        {daysUntil ? (
          <TextWidget
            text={daysUntil}
            style={{
              fontSize: 10,
              color: muted,
              fontFamily: typography.fontFamily.sans,
              marginTop: 4,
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
        backgroundColor: background,
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
      }}
    >
      {graphicSvg ? (
        <SvgWidget svg={graphicSvg} style={{ width: 36, height: 36, marginRight: 12 }} />
      ) : null}
      <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
        <TextWidget
          text={name}
          style={{
            fontSize: 14,
            color: text,
            fontFamily: typography.fontFamily.sans,
          }}
        />
        <TextWidget
          text={dateLabel}
          style={{
            fontSize: 12,
            color: muted,
            fontFamily: typography.fontFamily.sans,
            marginTop: 2,
          }}
        />
        {daysUntil ? (
          <TextWidget
            text={daysUntil}
            style={{
              fontSize: 10,
              color: muted,
              fontFamily: typography.fontFamily.sans,
              marginTop: 2,
            }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}