import { useCallback, useMemo, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { WidgetPreview as AndroidWidgetPreview } from 'react-native-android-widget';
import { SvgXml } from 'react-native-svg';

import { isAndroidWidgetAvailable } from '@/utils/nativeAvailability';
import { widgetInk } from '@/utils/widgetInk';
import {
  WIDGET_FRAME_GLYPH_SIZE,
  WIDGET_GLYPH_SIZE,
  WIDGET_GLYPH_SIZE_SMALL,
  WIDGET_LINEAR_SVG_HEIGHT,
  WIDGET_PADDING,
  circularGraphicSize,
} from '@/utils/widgetLayout';
import { typography } from '@/theme/typography';
import { homeWidgetElement, type HomeWidgetModels } from '@/widgets/homeWidgetElement';
import type { NativeHolidayWidgetProps } from '@/widgets/HolidayWidget';
import type { NativeStatsWidgetProps } from '@/widgets/StatsWidget';
import type { NativeTimerWidgetProps } from '@/widgets/TimerWidget';

interface HomeWidgetPreviewProps {
  name: string;
  models: HomeWidgetModels;
  width: number;
  height: number;
}

export function HomeWidgetPreview({ name, models, width, height }: HomeWidgetPreviewProps) {
  const cacheKey = useMemo(
    () =>
      JSON.stringify({
        name,
        width,
        height,
        timer: models.timers[name] ?? models.timers.TimerCircular,
        holiday: models.holiday,
        stats: models.stats,
        statsSolo: models.statsSolo,
      }),
    [name, width, height, models],
  );

  const renderWidget = useCallback(() => homeWidgetElement(name, models), [cacheKey, models, name]);

  if (Platform.OS === 'android' && isAndroidWidgetAvailable()) {
    return (
      <View style={{ width, height, overflow: 'hidden' }}>
        <View style={styles.androidOffset}>
          <AndroidWidgetPreview
            width={width}
            height={height}
            showBorder={false}
            renderWidget={renderWidget}
          />
        </View>
      </View>
    );
  }

  return <JsHomeWidgetPreview name={name} models={models} width={width} height={height} />;
}

function JsHomeWidgetPreview({ name, models, width, height }: HomeWidgetPreviewProps) {
  if (name === 'HolidayWidget' || name === 'HolidayWidgetStrip') {
    return (
      <View style={{ width, height }}>
        <JsHoliday body={models.holiday} />
      </View>
    );
  }
  if (name === 'StatsWidget' || name === 'StatsWidgetTall') {
    return (
      <View style={{ width, height }}>
        <JsStats body={models.stats} />
      </View>
    );
  }
  if (name === 'StatsSoloWidget') {
    return (
      <View style={{ width, height }}>
        <JsStats body={models.statsSolo} />
      </View>
    );
  }
  const timer = models.timers[name] ?? models.timers.TimerCircular;
  return (
    <View style={{ width, height }}>
      <JsTimer body={timer} />
    </View>
  );
}

function Face({
  uri,
  dim,
  color,
  children,
}: {
  uri?: string | null;
  dim?: number;
  color: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.face, { backgroundColor: uri ? 'transparent' : color }]}>
      {uri ? (
        <>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: `rgba(8, 8, 10, ${Math.min(100, Math.max(0, dim ?? 32)) / 100})` },
            ]}
          />
        </>
      ) : null}
      {children}
    </View>
  );
}

function JsTimer({ body }: { body: NativeTimerWidgetProps }) {
  const onPhoto = Boolean(body.backgroundImageUri);
  const ink = widgetInk(body, onPhoto);
  const face = (
    <Face uri={body.backgroundImageUri} dim={body.backgroundDim} color={body.background}>
      {body.kind === 'circular' ? (
        <JsCircular body={body} ink={ink} />
      ) : body.kind === 'linear' ? (
        <JsLinear body={body} ink={ink} />
      ) : body.kind === 'dotGrid' ? (
        <View style={styles.fill}>
          {body.graphicSvg ? <SvgXml xml={body.graphicSvg} width="100%" height="100%" /> : null}
        </View>
      ) : (
        <JsFrame body={body} ink={ink} />
      )}
    </Face>
  );
  return face;
}

function JsCircular({
  body,
  ink,
}: {
  body: NativeTimerWidgetProps;
  ink: { text: string; muted: string };
}) {
  const size = circularGraphicSize(body.width, body.height);
  return (
    <View style={[styles.center, { padding: WIDGET_PADDING.circular }]}>
      <View style={{ width: size, height: size }}>
        {body.graphicSvg ? <SvgXml xml={body.graphicSvg} width={size} height={size} /> : null}
        <View style={[StyleSheet.absoluteFill, styles.center, { padding: Math.round(size * 0.18) }]}>
          {body.secondary ? (
            <Text style={[styles.sans, { color: ink.muted, fontSize: Math.max(9, Math.round(size * 0.07)) }]}>
              {body.secondary}
            </Text>
          ) : null}
          <Text
            style={[
              styles.display,
              { color: ink.text, fontSize: Math.max(16, Math.round(size * 0.2)) },
            ]}
            numberOfLines={1}
          >
            {body.primary}
          </Text>
          <Text style={[styles.sans, { color: ink.muted, fontSize: Math.max(9, Math.round(size * 0.08)), marginTop: 2 }]}>
            {body.label}
          </Text>
        </View>
      </View>
    </View>
  );
}

function JsLinear({
  body,
  ink,
}: {
  body: NativeTimerWidgetProps;
  ink: { text: string; muted: string };
}) {
  return (
    <View style={[styles.center, { padding: WIDGET_PADDING.linear }]}>
      {body.graphicSvg ? (
        <SvgXml xml={body.graphicSvg} width="100%" height={WIDGET_LINEAR_SVG_HEIGHT} />
      ) : null}
      <View style={styles.row}>
        <Text style={[styles.display, { color: ink.text, fontSize: 22 }]}>{body.primary}</Text>
        {body.label && !body.primary.includes('%') ? (
          <Text style={[styles.sans, { color: ink.muted, fontSize: 13, marginLeft: 5 }]}>{body.label}</Text>
        ) : null}
      </View>
    </View>
  );
}

function JsFrame({
  body,
  ink,
}: {
  body: NativeTimerWidgetProps;
  ink: { text: string; muted: string };
}) {
  const showUpcoming = Boolean(body.graphicSvg || body.upcomingName);
  return (
    <View style={{ flex: 1, padding: WIDGET_PADDING.frame }}>
      <View style={[styles.frameInner, { borderColor: ink.text }]}>
        <View style={styles.frameHero}>
          <Text style={[styles.display, { color: ink.text, fontSize: 28 }]} numberOfLines={1}>
            {body.primary}
          </Text>
          <Text style={[styles.sans, { color: ink.muted, fontSize: 10, marginTop: 2 }]}>{body.label}</Text>
        </View>
        {showUpcoming ? (
          <View style={{ alignItems: 'center', width: '100%' }}>
            <View style={styles.frameDivider}>
              <View style={[styles.frameLine, { backgroundColor: ink.text }]} />
              {body.graphicSvg ? (
                <SvgXml xml={body.graphicSvg} width={WIDGET_FRAME_GLYPH_SIZE} height={WIDGET_FRAME_GLYPH_SIZE} />
              ) : null}
              <View style={[styles.frameLine, { backgroundColor: ink.text }]} />
            </View>
            {body.upcomingName ? (
              <Text style={[styles.sansBold, { color: ink.text, fontSize: 11, textAlign: 'center' }]} numberOfLines={2}>
                {body.upcomingName}
              </Text>
            ) : null}
            {body.upcomingCountdown ? (
              <Text style={[styles.sans, { color: ink.muted, fontSize: 10, marginTop: 2 }]} numberOfLines={1}>
                {body.upcomingCountdown}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function JsHoliday({ body }: { body: NativeHolidayWidgetProps }) {
  const onPhoto = Boolean(body.backgroundImageUri);
  const ink = widgetInk(body, onPhoto);
  const compact = body.layoutSize === 'small';
  return (
    <Face uri={body.backgroundImageUri} dim={body.backgroundDim} color={body.background}>
      <View
        style={[
          compact ? styles.holidaySmall : styles.holidayRow,
          { padding: compact ? WIDGET_PADDING.holidaySmall : WIDGET_PADDING.holiday },
        ]}
      >
        {compact ? (
          <>
            <Text style={[styles.sansBold, { color: ink.text, fontSize: 13, textAlign: 'center' }]} numberOfLines={2}>
              {body.name}
            </Text>
            {body.graphicSvg ? (
              <SvgXml xml={body.graphicSvg} width={WIDGET_GLYPH_SIZE_SMALL} height={WIDGET_GLYPH_SIZE_SMALL} />
            ) : null}
            <Text style={[styles.sans, { color: ink.muted, fontSize: 11, textAlign: 'center' }]}>{body.dateLabel}</Text>
            {body.daysUntil ? (
              <Text style={[styles.sans, { color: ink.muted, fontSize: 10, textAlign: 'center' }]}>{body.daysUntil}</Text>
            ) : null}
          </>
        ) : (
          <>
            {body.graphicSvg ? (
              <SvgXml xml={body.graphicSvg} width={WIDGET_GLYPH_SIZE} height={WIDGET_GLYPH_SIZE} />
            ) : null}
            <View style={{ flex: 1, marginLeft: body.graphicSvg ? 12 : 0 }}>
              <Text style={[styles.sansBold, { color: ink.text, fontSize: 14 }]} numberOfLines={2}>
                {body.name}
              </Text>
              <Text style={[styles.sans, { color: ink.muted, fontSize: 12, marginTop: 2 }]}>{body.dateLabel}</Text>
              {body.daysUntil ? (
                <Text style={[styles.sans, { color: ink.muted, fontSize: 10, marginTop: 2 }]}>{body.daysUntil}</Text>
              ) : null}
            </View>
          </>
        )}
      </View>
    </Face>
  );
}

function JsStats({ body }: { body: NativeStatsWidgetProps }) {
  const onPhoto = Boolean(body.backgroundImageUri);
  const ink = widgetInk(body, onPhoto);
  const column = (title: string, value: string, unit: string, lines: string[]) => (
    <View style={styles.statCol}>
      <Text style={[styles.sans, { color: ink.muted, fontSize: 13, marginBottom: 8 }]}>{title}</Text>
      <Text style={[styles.display, { color: ink.text, fontSize: 30 }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.sans, { color: ink.muted, fontSize: 13, marginTop: 2 }]}>{unit}</Text>
      {lines.map((line) => (
        <Text key={line} style={[styles.sans, { color: ink.muted, fontSize: 12, marginTop: 2 }]}>
          {line}
        </Text>
      ))}
    </View>
  );

  return (
    <Face uri={body.backgroundImageUri} dim={body.backgroundDim} color={body.background}>
      {body.layout === 'solo' ? (
        <View style={[styles.fill, { padding: WIDGET_PADDING.stats }]}>
          {column(body.soloTitle ?? 'осталось', body.soloValue ?? '—', body.soloLabel ?? '', body.soloDetailLines ?? [])}
        </View>
      ) : (
        <View
          style={[
            styles.statsRoot,
            body.layout === 'tall' ? styles.statsTall : styles.statsWide,
            { padding: WIDGET_PADDING.stats },
          ]}
        >
          {column('прошло', body.elapsedValue, body.elapsedLabel, body.elapsedDetailLines ?? [])}
          <View
            style={
              body.layout === 'tall'
                ? [styles.dividerTall, { backgroundColor: body.overlayBorder }]
                : [styles.dividerWide, { backgroundColor: body.overlayBorder }]
            }
          />
          {column('осталось', body.remainingValue, body.remainingLabel, body.remainingDetailLines ?? [])}
        </View>
      )}
    </Face>
  );
}

const styles = StyleSheet.create({
  androidOffset: {
    margin: -1,
  },
  face: {
    flex: 1,
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  frameInner: {
    flex: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  frameHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 4,
    gap: 6,
  },
  frameLine: {
    flex: 1,
    height: 1,
    opacity: 0.75,
  },
  holidaySmall: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  holidayRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsWide: {
    flexDirection: 'row',
  },
  statsTall: {
    flexDirection: 'column',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  dividerWide: {
    width: 1,
    height: 64,
    marginHorizontal: 4,
  },
  dividerTall: {
    height: 1,
    width: 72,
    marginVertical: 6,
  },
  sans: {
    fontFamily: typography.fontFamily.sans,
  },
  sansBold: {
    fontFamily: typography.fontFamily.sansBold,
  },
  display: {
    fontFamily: typography.fontFamily.display,
  },
});
