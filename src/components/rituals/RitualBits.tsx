import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { ScreenHeader } from '@/components/common/ScreenHeader';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { SERVICE_QUOTES } from '@/utils/serviceRituals';

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export function RitualIcon({ name, color, size = 22 }: { name: string; color: string; size?: number }) {
  return <MaterialCommunityIcons name={name as IconName} size={size} color={color} />;
}

export function RitualScreen({
  title,
  tabs,
  children,
}: {
  title: string;
  tabs?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <ScreenHeader title={title} />
        {tabs}
        {children}
      </SafeAreaView>
    </View>
  );
}

export function RitualLoading() {
  const theme = useAppTheme();
  return (
    <View style={styles.centered}>
      <ActivityIndicator size="large" color={theme.text.primary} />
    </View>
  );
}

export function RitualMissingDates() {
  const theme = useAppTheme();
  return (
    <View style={styles.missing}>
      <Text style={[styles.missingText, { color: theme.text.secondary }]}>
        Сначала укажите даты службы в настройках таймера.
      </Text>
    </View>
  );
}

export function RitualCard({ children }: { children: ReactNode }) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
      ]}
    >
      {children}
    </View>
  );
}

export function MeasureTrack({ ratio }: { ratio: number }) {
  const theme = useAppTheme();
  const width = `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%` as const;
  return (
    <View style={[styles.track, { backgroundColor: theme.overlay.muted }]}>
      <View style={[styles.trackFill, { width, backgroundColor: theme.text.accent }]} />
    </View>
  );
}

export function QuoteLine({ seedIndex }: { seedIndex: number }) {
  const theme = useAppTheme();
  const [shift, setShift] = useState(0);
  const index = (seedIndex + shift) % SERVICE_QUOTES.length;
  const line = SERVICE_QUOTES[index] ?? SERVICE_QUOTES[0];

  return (
    <RitualCard>
      <View style={styles.quoteHead}>
        <Text style={[styles.kicker, { color: theme.text.secondary }]}>Строка дня</Text>
        <Pressable
          onPress={() => setShift((value) => value + 1)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Другая строка"
        >
          <RitualIcon name="refresh" color={theme.text.secondary} size={18} />
        </Pressable>
      </View>
      <Text style={[styles.quote, { color: theme.text.primary }]}>«{line}»</Text>
    </RitualCard>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missing: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 32,
  },
  missingText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    lineHeight: 22,
  },
  card: {
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    padding: 16,
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 4,
  },
  quoteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kicker: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  quote: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 18,
    lineHeight: 24,
    marginTop: 10,
  },
});
