import { FlexWidget, TextWidget } from 'react-native-android-widget';

import type { WidgetPreviewSize } from '@/types/widgets';
import { inferWidgetPreviewSize, WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import { WIDGET_PADDING, scaleWidgetPx, widgetContentScale } from '@/utils/widgetLayout';
import type { NativeWidgetColors } from '@/utils/widgetStudio';
import { WidgetFace } from '@/widgets/WidgetFace';
import { nativeWidgetTextStyle, widgetFont } from '@/widgets/widgetTextStyle';

export type NativeStatsLayout = 'wide' | 'tall' | 'solo';

export interface NativeStatsWidgetProps {
  layout: NativeStatsLayout;
  width: number;
  height: number;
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

function statsDesignSize(layout: NativeStatsLayout) {
  if (layout === 'solo') {
    return WIDGET_SIZE_DP.small;
  }
  if (layout === 'tall') {
    return WIDGET_SIZE_DP.tall;
  }
  return WIDGET_SIZE_DP.wide;
}

function StatColumn({
  title,
  value,
  unit,
  detailLines,
  text,
  muted,
  onPhoto,
  compact,
  scale,
}: {
  title: string;
  value: string;
  unit: string;
  detailLines: string[];
  text: NativeWidgetColors['text'];
  muted: NativeWidgetColors['muted'];
  onPhoto: boolean;
  compact?: boolean;
  scale: number;
}) {
  const ink = nativeWidgetTextStyle({ text, muted }, onPhoto, 'text');
  const dim = nativeWidgetTextStyle({ text, muted }, onPhoto, 'muted');
  const detailSize = compact ? 12 : 13;
  const detailGap = compact ? 1 : 2;
  const detailTop = compact ? 10 : 12;

  return (
    <FlexWidget
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: scaleWidgetPx(6, scale),
      }}
    >
      <TextWidget
        text={title}
        allowFontScaling={false}
        style={{
          fontSize: scaleWidgetPx(13, scale),
          fontFamily: widgetFont.sans,
          marginBottom: scaleWidgetPx(8, scale),
          ...dim,
        }}
      />
      <FlexWidget style={{ alignItems: 'center' }}>
        <TextWidget
          text={value}
          allowFontScaling={false}
          truncate="END"
          maxLines={1}
          style={{
            fontSize: scaleWidgetPx(compact ? 30 : 32, scale),
            fontFamily: widgetFont.display,
            adjustsFontSizeToFit: true,
            textAlign: 'center',
            ...ink,
          }}
        />
        <TextWidget
          text={unit}
          allowFontScaling={false}
          style={{
            fontSize: scaleWidgetPx(13, scale),
            fontFamily: widgetFont.sans,
            marginTop: scaleWidgetPx(2, scale),
            textAlign: 'center',
            ...dim,
          }}
        />
      </FlexWidget>
      {detailLines.map((line, index) => (
        <TextWidget
          key={`${index}-${line}`}
          text={line}
          allowFontScaling={false}
          truncate="END"
          maxLines={1}
          style={{
            fontSize: scaleWidgetPx(detailSize, scale),
            fontFamily: widgetFont.sans,
            textAlign: 'center',
            marginTop: scaleWidgetPx(index === 0 ? detailTop : detailGap, scale),
            ...dim,
          }}
        />
      ))}
    </FlexWidget>
  );
}

export function StatsWidget(props: NativeStatsWidgetProps) {
  const background = props.backgroundImageUri ? 'rgba(0, 0, 0, 0)' : props.background;
  return (
    <WidgetFace
      imageUri={props.backgroundImageUri}
      dim={props.backgroundDim}
      width={props.width}
      height={props.height}
    >
      <StatsWidgetBody {...props} background={background} />
    </WidgetFace>
  );
}

function StatsWidgetBody({
  layout,
  width,
  height,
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
  backgroundImageUri,
}: NativeStatsWidgetProps) {
  const onPhoto = Boolean(backgroundImageUri);
  const scale = widgetContentScale(width, height, statsDesignSize(layout));

  if (layout === 'solo') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundColor: background,
          justifyContent: 'center',
          alignItems: 'center',
          padding: scaleWidgetPx(WIDGET_PADDING.stats, scale),
        }}
      >
        <StatColumn
          title={soloTitle}
          value={soloValue}
          unit={soloLabel}
          detailLines={soloDetailLines}
          text={text}
          muted={muted}
          onPhoto={onPhoto}
          compact
          scale={scale}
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
        padding: scaleWidgetPx(WIDGET_PADDING.stats, scale),
      }}
    >
      <StatColumn
        title="прошло"
        value={elapsedValue}
        unit={elapsedLabel}
        detailLines={elapsedDetailLines}
        text={text}
        muted={muted}
        onPhoto={onPhoto}
        compact
        scale={scale}
      />
      <FlexWidget
        style={
          tall
            ? {
                height: 1,
                width: scaleWidgetPx(72, scale),
                backgroundColor: overlayBorder,
                marginVertical: scaleWidgetPx(6, scale),
              }
            : {
                width: 1,
                height: scaleWidgetPx(64, scale),
                backgroundColor: overlayBorder,
                marginHorizontal: scaleWidgetPx(4, scale),
              }
        }
      />
      <StatColumn
        title="осталось"
        value={remainingValue}
        unit={remainingLabel}
        detailLines={remainingDetailLines}
        text={text}
        muted={muted}
        onPhoto={onPhoto}
        compact
        scale={scale}
      />
    </FlexWidget>
  );
}

export function layoutSizeToStatsLayout(
  size: WidgetPreviewSize,
  solo: boolean,
  viewport?: { width: number; height: number },
): NativeStatsLayout {
  if (solo) {
    return 'solo';
  }
  const inferred = viewport ? inferWidgetPreviewSize(viewport.width, viewport.height) : size;
  return inferred === 'tall' ? 'tall' : 'wide';
}
