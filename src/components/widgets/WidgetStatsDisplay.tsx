import { StyleSheet, Text, View } from 'react-native';

import { timerPhotoTextStyles } from '@/components/timer/timerPhotoStyles';
import {
  elapsedRemainingLabel,
  statCardUnitText,
} from '@/components/timer/timerStatCardStyles';
import type { TimerCenterDisplay } from '@/types/timer';
import type { WidgetPreviewSize } from '@/types/widgets';
import type { StatCardDisplay } from '@/utils/timerCalculations';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

export type WidgetStatsLayout = 'dual' | 'solo';

interface WidgetStatsDisplayProps {
  layout: WidgetStatsLayout;
  size: WidgetPreviewSize;
  elapsed: StatCardDisplay;
  remaining: StatCardDisplay;
  solo?: StatCardDisplay;
  soloTitle?: string;
  photoBackground?: boolean;
  centerDisplay?: TimerCenterDisplay;
}

function StatBlock({
  title,
  display,
  photoBackground,
  dense,
  fullWidth,
}: {
  title: string;
  display: StatCardDisplay;
  photoBackground: boolean;
  /** Как у виджета «один показатель»: размеры и отступы строк. */
  dense?: boolean;
  /** Колонка на всю ширину (2×2 и 2×4). */
  fullWidth?: boolean;
}) {
  const theme = useAppTheme();
  const ink = photoBackground ? '#F2F0EC' : theme.text.primary;
  const muted = photoBackground ? '#F2F0EC' : theme.text.secondary;

  return (
    <View style={[styles.column, fullWidth && styles.columnCompact]}>
      <Text
        style={[
          elapsedRemainingLabel.label,
          { color: muted },
          photoBackground && styles.photoText,
          dense && styles.titleCompact,
        ]}
      >
        {title}
      </Text>
      <View style={styles.primaryBlock}>
        <Text
          style={[
            styles.primaryValue,
            dense && styles.primaryValueCompact,
            { color: ink },
            photoBackground && timerPhotoTextStyles.heroNumber,
          ]}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {display.primaryValue}
        </Text>
        <Text
          style={[
            styles.unitLabel,
            dense && styles.unitLabelCompact,
            { color: muted },
            photoBackground && styles.photoText,
          ]}
        >
          {display.unitLabel}
        </Text>
      </View>
      {display.detailLines.length > 0 ? (
        <View style={[styles.detailBlock, dense && styles.detailBlockCompact]}>
          {display.detailLines.map((line, index) => (
            <Text
              key={index}
              style={[
                styles.detailLine,
                dense && styles.detailLineCompact,
                { color: muted },
                photoBackground && styles.photoText,
              ]}
            >
              {line}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function WidgetStatsDisplay({
  layout,
  size,
  elapsed,
  remaining,
  solo,
  soloTitle = 'осталось',
  photoBackground = false,
}: WidgetStatsDisplayProps) {
  const theme = useAppTheme();

  if (layout === 'solo' && solo) {
    return (
      <View style={styles.soloRoot}>
        <StatBlock
          title={soloTitle}
          display={solo}
          photoBackground={photoBackground}
          dense
          fullWidth
        />
      </View>
    );
  }

  const tall = size === 'tall';
  const dividerColor = photoBackground ? 'rgba(242, 240, 236, 0.38)' : theme.overlay.border;

  return (
    <View style={[styles.dualRoot, tall && styles.dualRootTall]}>
      <StatBlock
        title="прошло"
        display={elapsed}
        photoBackground={photoBackground}
        dense
        fullWidth={tall}
      />
      <View
        style={[
          styles.divider,
          tall ? styles.dividerTall : styles.dividerWide,
          { backgroundColor: dividerColor },
        ]}
      />
      <StatBlock
        title="осталось"
        display={remaining}
        photoBackground={photoBackground}
        dense
        fullWidth={tall}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  soloRoot: {
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  dualRoot: {
    width: '100%',
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  dualRootTall: {
    flexDirection: 'column',
    justifyContent: 'space-evenly',
    paddingVertical: 6,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    minWidth: 0,
  },
  columnCompact: {
    flex: 0,
    width: '100%',
  },
  primaryBlock: {
    alignItems: 'center',
  },
  titleCompact: {
    fontSize: 13,
  },
  primaryValue: {
    fontFamily: typography.fontFamily.display,
    fontSize: 34,
    lineHeight: 38,
  },
  primaryValueCompact: {
    fontSize: 30,
    lineHeight: 34,
  },
  unitLabel: {
    ...statCardUnitText,
    marginTop: 2,
    textAlign: 'center',
  },
  unitLabelCompact: {
    fontSize: 13,
  },
  detailBlock: {
    marginTop: 12,
    alignItems: 'center',
    gap: 2,
  },
  detailBlockCompact: {
    marginTop: 10,
    gap: 1,
  },
  detailLine: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  detailLineCompact: {
    fontSize: 12,
    lineHeight: 15,
  },
  divider: {},
  dividerWide: {
    width: 1,
    alignSelf: 'stretch',
    marginVertical: 8,
  },
  dividerTall: {
    height: 1,
    width: '72%',
    marginVertical: 4,
  },
  photoText: {
    textShadowColor: 'rgba(0, 0, 0, 0.48)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});