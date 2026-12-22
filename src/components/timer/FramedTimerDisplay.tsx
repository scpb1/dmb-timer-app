import { StyleSheet, Text, View } from 'react-native';

import { ContextMenuTrigger, type ContextMenuPress } from '@/components/common/ContextMenu';
import { EventGlyphBadge } from '@/components/events/EventGlyphBadge';
import { timerEventGlyphColorOverride } from '@/components/timer/timerEventGlyphColor';
import { CenterDisplayToggle } from '@/components/timer/CenterDisplayToggle';
import type { TimerCenterDisplay } from '@/types/timer';
import { timerPhotoTextStyles } from '@/components/timer/timerPhotoStyles';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { EventGlyph } from '@/utils/eventGlyphs';
import {
  formatTimerUpcomingCountdown,
  timerUpcomingDisplayName,
  type TimerUpcomingItem,
} from '@/utils/timerUpcoming';

interface FramedTimerDisplayProps {
  primaryValue: string;
  primaryValueFont?: 'display' | 'text';
  unitLabel: string;
  upcoming: TimerUpcomingItem | null;
  glyph: EventGlyph | null;
  photoBackground?: boolean;
  centerDisplay?: TimerCenterDisplay;
  onCenterDisplayChange?: (display: TimerCenterDisplay) => void;
  omitDemobilizationCountdown?: boolean;
  onTimerTypePress?: ContextMenuPress;
  onUpcomingPress?: ContextMenuPress;
  /** Виджет: квадратная рамка с равными отступами от краёв области. */
  layout?: 'default' | 'widget';
  frameSide?: number;
}

export function FramedTimerDisplay({
  primaryValue,
  primaryValueFont = 'display',
  unitLabel,
  upcoming,
  glyph,
  photoBackground = false,
  centerDisplay = 'remaining',
  onCenterDisplayChange,
  omitDemobilizationCountdown = false,
  onTimerTypePress,
  onUpcomingPress,
  layout = 'default',
  frameSide,
}: FramedTimerDisplayProps) {
  const isWidget = layout === 'widget';
  const side = isWidget ? Math.max(120, frameSide ?? 200) : 0;
  const pad = isWidget ? Math.round(side * 0.07) : 0;
  const primarySize = isWidget ? Math.round(side * 0.19) : 72;
  const unitSize = isWidget ? 10 : 18;
  const heroBottomPad =
    upcoming && glyph && isWidget ? Math.round(side * 0.06) : 0;
  const iconSize = isWidget ? Math.max(24, Math.round(side * 0.1)) : 36;

  const theme = useAppTheme();
  const textPrimary = photoBackground ? '#F2F0EC' : theme.text.primary;
  const textSecondary = photoBackground ? '#F2F0EC' : theme.text.secondary;
  const borderColor = photoBackground ? 'rgba(242, 240, 236, 0.92)' : theme.text.primary;

  const showUpcomingSubtitle = upcoming
    ? formatTimerUpcomingCountdown(upcoming, new Date(), omitDemobilizationCountdown)
    : null;

  return (
    <View style={[styles.root, isWidget && styles.rootWidget]}>
      {onCenterDisplayChange ? (
        <View style={styles.toggleRow}>
          <CenterDisplayToggle
            value={centerDisplay}
            onChange={onCenterDisplayChange}
            photoBackground={photoBackground}
          />
        </View>
      ) : null}

      <ContextMenuTrigger
        onPress={onTimerTypePress}
        label="Тип таймера"
        style={[
          styles.frame,
          isWidget && {
            width: side,
            height: side,
            maxWidth: side,
            minHeight: side,
            paddingHorizontal: pad,
            paddingVertical: pad,
          },
          { borderColor },
        ]}
      >
        <View
          style={[
            styles.heroZone,
            upcoming && glyph && isWidget ? styles.heroZoneWithUpcomingWidget : null,
            isWidget && styles.heroZoneWidget,
            heroBottomPad > 0 ? { paddingBottom: heroBottomPad } : null,
          ]}
        >
          <View style={isWidget ? styles.heroValueColumn : undefined}>
            <Text
              style={[
                styles.primaryValue,
                primaryValueFont === 'text' && styles.primaryValueWord,
                isWidget && { fontSize: primarySize, lineHeight: primarySize + 2 },
                primaryValueFont === 'text' &&
                  isWidget && { fontSize: Math.round(primarySize * 0.72), lineHeight: Math.round(primarySize * 0.72) + 2 },
                { color: textPrimary },
                photoBackground && timerPhotoTextStyles.heroNumber,
              ]}
              adjustsFontSizeToFit
              numberOfLines={1}
            >
              {primaryValue}
            </Text>
            <Text
              style={[
                styles.unitLabel,
                isWidget && styles.unitLabelWidget,
                isWidget && { fontSize: unitSize, lineHeight: unitSize + 2 },
                { color: textSecondary },
                photoBackground && styles.photoText,
              ]}
            >
              {unitLabel}
            </Text>
          </View>
        </View>

        {upcoming && glyph ? (
          <ContextMenuTrigger
            onPress={onUpcomingPress}
            label="Событие на таймере"
            style={styles.upcomingBlock}
          >
            <View style={[styles.dividerRow, isWidget && styles.dividerRowWidget]}>
              <View style={[styles.dividerLine, { backgroundColor: borderColor }]} />
              <View style={[styles.iconWrap, isWidget && { width: iconSize, height: iconSize }]}>
                <EventGlyphBadge
                  glyph={glyph}
                  compact
                  color={timerEventGlyphColorOverride(glyph, photoBackground)}
                />
              </View>
              <View style={[styles.dividerLine, { backgroundColor: borderColor }]} />
            </View>

            <View style={[styles.bottomSection, isWidget && styles.bottomSectionWidget]}>
              <Text
                style={[
                  styles.upcomingName,
                  isWidget ? styles.upcomingNameWidget : null,
                  { color: textPrimary },
                  photoBackground && styles.photoText,
                ]}
                numberOfLines={2}
              >
                {timerUpcomingDisplayName(upcoming)}
              </Text>
              {showUpcomingSubtitle ? (
                <Text
                  style={[
                    styles.upcomingSubtitle,
                    isWidget ? styles.upcomingSubtitleWidget : null,
                    { color: textSecondary },
                    photoBackground && styles.photoText,
                  ]}
                  numberOfLines={isWidget ? 1 : undefined}
                >
                  {showUpcomingSubtitle}
                </Text>
              ) : null}
            </View>
          </ContextMenuTrigger>
        ) : null}
      </ContextMenuTrigger>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  rootWidget: {
    paddingHorizontal: 0,
  },
  toggleRow: {
    width: '100%',
    marginBottom: 8,
  },
  frame: {
    width: '100%',
    maxWidth: 320,
    minHeight: 280,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 28,
    flexDirection: 'column',
  },
  heroZone: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    minHeight: 0,
  },
  heroZoneWithUpcomingWidget: {
    justifyContent: 'flex-end',
  },
  heroValueColumn: {
    alignItems: 'center',
    maxWidth: '100%',
  },
  unitLabelWidget: {
    marginTop: 0,
    textAlign: 'center',
  },
  heroZoneWidget: {
    flex: 1,
  },
  upcomingBlock: {
    flexShrink: 0,
    width: '100%',
  },
  primaryValue: {
    fontFamily: typography.fontFamily.display,
    fontSize: 72,
    lineHeight: 76,
    textAlign: 'center',
  },
  primaryValueWord: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 40,
    lineHeight: 46,
  },
  unitLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 18,
    marginTop: 4,
    textAlign: 'center',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
  },
  dividerRowWidget: {
    marginVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    opacity: 0.75,
  },
  iconWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
  },
  bottomSection: {
    alignItems: 'center',
    paddingTop: 8,
    gap: 4,
  },
  bottomSectionWidget: {
    paddingTop: 2,
    gap: 2,
    flexShrink: 1,
  },
  upcomingName: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 17,
    textAlign: 'center',
  },
  upcomingNameWidget: {
    fontSize: 12,
  },
  upcomingSubtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    textAlign: 'center',
    opacity: 0.9,
  },
  upcomingSubtitleWidget: {
    fontSize: 8,
    lineHeight: 10,
    opacity: 0.9,
  },
  photoText: {
    textShadowColor: 'rgba(0, 0, 0, 0.48)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});
