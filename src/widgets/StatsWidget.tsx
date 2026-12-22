import { FlexWidget, TextWidget } from 'react-native-android-widget';

import type { WidgetPreviewSize } from '@/types/widgets';
import { inferWidgetPreviewSize } from '@/utils/widgetDraft';
import { statsWidgetMetrics } from '@/utils/widgetLayout';
import { WIDGET_EMPTY_PRIMARY, WIDGET_EMPTY_TIMER } from '@/utils/widgetInk';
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
  themeId?: string | null;
  cardBorder?: NativeWidgetColors['overlayBorder'];
}

function StatColumn({
  title,
  value,
  unit,
  detailLines,
  text,
  muted,
  onPhoto,
  metrics,
}: {
  title: string;
  value: string;
  unit: string;
  detailLines: string[];
  text: NativeWidgetColors['text'];
  muted: NativeWidgetColors['muted'];
  onPhoto: boolean;
  metrics: ReturnType<typeof statsWidgetMetrics>;
}) {
  const ink = nativeWidgetTextStyle({ text, muted }, onPhoto, 'text');
  const dim = nativeWidgetTextStyle({ text, muted }, onPhoto, 'muted');

  return (
    <FlexWidget
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: metrics.columnPad,
      }}
    >
      <TextWidget
        text={title}
        allowFontScaling={false}
        style={{
          fontSize: metrics.titleSize,
          fontFamily: widgetFont.sans,
          marginBottom: metrics.titleGap,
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
            fontSize: metrics.valueSize,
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
            fontSize: metrics.unitSize,
            fontFamily: widgetFont.sans,
            marginTop: metrics.unitGap,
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
            fontSize: metrics.detailSize,
            fontFamily: widgetFont.sans,
            textAlign: 'center',
            marginTop: index === 0 ? metrics.detailTop : metrics.detailGap,
            ...dim,
          }}
        />
      ))}
    </FlexWidget>
  );
}

export function StatsWidget(props: NativeStatsWidgetProps) {
  return (
    <WidgetFace
      imageUri={props.backgroundImageUri}
      dim={props.backgroundDim}
      width={props.width}
      height={props.height}
      borderColor={props.cardBorder ?? props.overlayBorder}
      themeId={props.themeId}
    >
      <StatsWidgetBody {...props} />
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
  text,
  muted,
  overlayBorder,
  backgroundImageUri,
}: NativeStatsWidgetProps) {
  const onPhoto = Boolean(backgroundImageUri);
  const metrics = statsWidgetMetrics(width, height, layout);
  const dim = nativeWidgetTextStyle({ text, muted }, onPhoto, 'muted');
  const empty =
    layout === 'solo'
      ? soloValue === WIDGET_EMPTY_PRIMARY
      : elapsedValue === WIDGET_EMPTY_PRIMARY && remainingValue === WIDGET_EMPTY_PRIMARY;

  if (empty) {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          justifyContent: 'center',
          alignItems: 'center',
          padding: metrics.pad,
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

  if (layout === 'solo') {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          justifyContent: 'center',
          alignItems: 'center',
          padding: metrics.pad,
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
          metrics={metrics}
        />
      </FlexWidget>
    );
  }

  const tall = layout === 'tall';
  const dividerColor = onPhoto ? 'rgba(242, 240, 236, 0.38)' : overlayBorder;
  const tallDividerWidth = Math.max(1, Math.round((width - metrics.pad * 2) * 0.72));

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: tall ? 'column' : 'row',
        justifyContent: 'center',
        alignItems: 'center',
        padding: metrics.pad,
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
        metrics={metrics}
      />
      <FlexWidget
        style={
          tall
            ? {
                height: 1,
                width: tallDividerWidth,
                backgroundColor: dividerColor,
                marginVertical: 4,
              }
            : {
                width: 1,
                height: 'match_parent',
                backgroundColor: dividerColor,
                marginVertical: 4,
                marginHorizontal: 4,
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
        metrics={metrics}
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
  if (viewport && viewport.width > 0 && viewport.height > 0) {
    return inferWidgetPreviewSize(viewport.width, viewport.height) === 'tall' ? 'tall' : 'wide';
  }
  return size === 'tall' ? 'tall' : 'wide';
}
