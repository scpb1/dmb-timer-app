import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EventGlyphBadge } from '@/components/events/EventGlyphBadge';
import { timerEventGlyphColorOverride } from '@/components/timer/timerEventGlyphColor';
import type { WidgetPreviewSize } from '@/types/widgets';
import type { EventGlyph } from '@/utils/eventGlyphs';
import { formatEventDate } from '@/utils/eventCalculations';
import { formatHolidayDate } from '@/utils/holidayCalculations';
import {
  formatTimerUpcomingCountdown,
  timerUpcomingDisplayName,
  type TimerUpcomingItem,
} from '@/utils/timerUpcoming';
import { widgetInk } from '@/utils/widgetInk';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface WidgetHolidayDisplayProps {
  item: TimerUpcomingItem;
  glyph: EventGlyph;
  size: WidgetPreviewSize;
  photoBackground?: boolean;
}

export function WidgetHolidayDisplay({
  item,
  glyph,
  size,
  photoBackground = false,
}: WidgetHolidayDisplayProps) {
  const theme = useAppTheme();
  const onPhoto = photoBackground;
  const { text: ink, muted } = widgetInk(
    { text: theme.text.primary, muted: theme.text.secondary },
    onPhoto,
  );
  const dateText =
    item.kind === 'event' ? formatEventDate(item.event.date) : formatHolidayDate(item.holiday);
  const countdown = useMemo(() => formatTimerUpcomingCountdown(item), [item]);
  const name = timerUpcomingDisplayName(item);

  if (size === 'small') {
    return (
      <View style={styles.smallRoot}>
        <Text style={[styles.smallName, { color: ink }, onPhoto && styles.photoText]} numberOfLines={2}>
          {name}
        </Text>
        <View style={styles.smallIcon}>
          <EventGlyphBadge
            glyph={glyph}
            compact
            color={timerEventGlyphColorOverride(glyph, onPhoto)}
          />
        </View>
        <Text style={[styles.smallDate, { color: muted }, onPhoto && styles.photoTextSecondary]}>
          {dateText}
        </Text>
        {countdown ? (
          <Text style={[styles.smallCountdown, { color: muted }, onPhoto && styles.photoTextSecondary]}>
            {countdown}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.stripRoot}>
      <EventGlyphBadge
        glyph={glyph}
        color={timerEventGlyphColorOverride(glyph, onPhoto)}
      />
      <View style={styles.stripContent}>
        <Text style={[styles.stripName, { color: ink }, onPhoto && styles.photoText]} numberOfLines={2}>
          {name}
        </Text>
        <Text style={[styles.stripDate, { color: muted }, onPhoto && styles.photoTextSecondary]}>
          {dateText}
        </Text>
        {countdown ? (
          <Text style={[styles.stripCountdown, { color: muted }, onPhoto && styles.photoTextSecondary]}>
            {countdown}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stripRoot: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
  },
  stripContent: {
    flex: 1,
    minWidth: 0,
  },
  stripName: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 14,
    marginBottom: 2,
  },
  stripDate: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  stripCountdown: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
    marginTop: 2,
  },
  smallRoot: {
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 6,
  },
  smallName: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 13,
    textAlign: 'center',
  },
  smallIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallDate: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 11,
    textAlign: 'center',
  },
  smallCountdown: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
    textAlign: 'center',
  },
  photoText: {
    textShadowColor: 'rgba(0, 0, 0, 0.48)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  photoTextSecondary: {
    textShadowColor: 'rgba(0, 0, 0, 0.42)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});