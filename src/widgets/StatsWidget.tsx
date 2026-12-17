import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { typography } from '@/theme/typography';
import type { WidgetPreviewSize } from '@/types/widgets';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';

export type NativeStatsLayout = 'wide' | 'tall' | 'solo';

export interface NativeStatsWidgetProps {
  layout: NativeStatsLayout;
  elapsedValue: string;
  elapsedLabel: string;
  remainingValue: string;
  remainingLabel: string;
  soloTitle?: string;
  soloValue?: string;
  soloLabel?: string;
  elapsedDetailLines?: string[];
  remainingDetailLines?: string[];
  soloDetailLines?: string[];
  background: NativeWidgetColors['background'];
  text: NativeWidgetColors['text'];
  muted: NativeWidgetColors['muted'];
  accent?: NativeWidgetColors['accent'];
  overlayFill: NativeWidgetColors['overlayFill'];
  overlayBorder: NativeWidgetColors['overlayBorder'];
  overlayMuted: NativeWidgetColors['overlayMuted'];
  backgroundImageUri?: string | null;
  backgroundDim?: number;
}

function StatColumn({
  title,
  value,
  unit,
  detailLines,
  text,
  muted,
  compact,
}: {
  title: string;
  value: string;
  unit: string;
  detailLines: string[];
  text: NativeWidgetColors['text'];
  muted: NativeWidgetColors['muted'];
  compact?: boolean;
}) {
  const detailSize = compact ? 12 : 13;
  const detailGap = compact ? 1 : 2;
  const detailTop = compact ? 10 : 12;

  return (
    <FlexWidget style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6 }}>
      <TextWidget
        text={title}
        style={{
          fontSize: 14,
          color: muted,
          fontFamily: typography.fontFamily.sans,
          marginBottom: 8,
        }}
      />
      <FlexWidget style={{ alignItems: 'center' }}>
        <TextWidget
          text={value}
          style={{
            fontSize: compact ? 30 : 32,
            color: text,
            fontFamily: typography.fontFamily.display,
          }}
        />
        <TextWidget
          text={unit}
          style={{
            fontSize: 14,
            color: muted,
            fontFamily: typography.fontFamily.sans,
            marginTop: 2,
          }}
        />
      </FlexWidget>
      {detailLines.map((line, index) => (
        <TextWidget
          key={`${index}-${line}`}
          text={line}
          style={{
            fontSize: detailSize,
            color: muted,
            fontFamily: typography.fontFamily.sans,
            marginTop: index === 0 ? detailTop : detailGap,
          }}
        />
      ))}
    </FlexWidget>
  );
}

export function StatsWidget(props: NativeStatsWidgetProps) {
  const background = props.backgroundImageUri ? 'rgba(0, 0, 0, 0)' : props.background;
  return (
    <WidgetFace imageUri={props.backgroundImageUri} dim={props.backgroundDim}>
      <StatsWidgetBody {...props} background={background} />
    </WidgetFace>
  );
}

function StatsWidgetBody({
  layout,
  elapsedValue,
  elapsedLabel,
  remainingValue,
  remainingLabel,
  soloTitle = 'осталось',
  soloValue = '—',
  soloLabel = '',
  elapsedDetailLines = [],
  remainingDetailLines = [],
  soloDetailLines = [],
  background,
  text,
  muted,
  overlayBorder,
}: NativeStatsWidgetProps) {
  if (layout === 'solo') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 12,
        }}
      >
        <StatColumn
          title={soloTitle}
          value={soloValue}
          unit={soloLabel}
          detailLines={soloDetailLines}
          text={text}
          muted={muted}
          compact
        />
      </FlexWidget>
    );
  }

  const tall = layout === 'tall';

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: background,
        flexDirection: tall ? 'column' : 'row',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 12,
      }}
    >
      <StatColumn
        title="прошло"
        value={elapsedValue}
        unit={elapsedLabel}
        detailLines={elapsedDetailLines}
        text={text}
        muted={muted}
        compact
      />
      <FlexWidget
        style={
          tall
            ? { height: 1, width: 72, backgroundColor: overlayBorder, marginVertical: 6 }
            : { width: 1, height: 64, backgroundColor: overlayBorder, marginHorizontal: 4 }
        }
      />
      <StatColumn
        title="осталось"
        value={remainingValue}
        unit={remainingLabel}
        detailLines={remainingDetailLines}
        text={text}
        muted={muted}
        compact
      />
    </FlexWidget>
  );
}

export function layoutSizeToStatsLayout(size: WidgetPreviewSize, solo: boolean): NativeStatsLayout {
  if (solo) {
    return 'solo';
  }
  return size === 'tall' ? 'tall' : 'wide';
}