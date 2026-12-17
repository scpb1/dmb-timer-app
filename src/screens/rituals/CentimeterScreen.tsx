import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import {
  MeasureTrack,
  RitualCard,
  RitualIcon,
  RitualLoading,
  RitualMissingDates,
  RitualScreen,
} from '@/components/rituals/RitualBits';
import { useServicePicture } from '@/hooks/useServicePicture';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { formatAhead, formatMeasure, type StripView } from '@/utils/serviceRituals';

const MARKS = 20;

function statusLine(strip: StripView): string {
  if (strip.status === 'done') {
    return 'Лента кончилась. Он дома.';
  }
  if (strip.status === 'before-service') {
    return 'Лента ждёт дня призыва.';
  }
  if (strip.status === 'waiting') {
    return `Резать начнётся ${format(strip.startsAt, 'd MMMM', { locale: ru })}.`;
  }
  if (strip.nextPieceInMs == null) {
    return 'Лента уже короче.';
  }
  return `Следующий сантиметр через ${formatAhead(strip.nextPieceInMs)}.`;
}

export function CentimeterScreen() {
  const theme = useAppTheme();
  const { isLoading, picture } = useServicePicture();
  const strip = picture?.centimeter;

  return (
    <RitualScreen title="Сантиметр">
      {isLoading ? (
        <RitualLoading />
      ) : !picture || !strip ? (
        <RitualMissingDates />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <RitualCard>
            <View style={styles.heroRow}>
              <View style={styles.heroText}>
                <Text style={[styles.heroValue, { color: theme.text.accent }]}>
                  {formatMeasure(strip.left)}
                </Text>
                <Text style={[styles.heroUnit, { color: theme.text.secondary }]}>см осталось</Text>
              </View>
              <RitualIcon name="content-cut" color={theme.text.accent} size={32} />
            </View>
            <View style={styles.marks}>
              {Array.from({ length: MARKS }, (_, index) => {
                const cut = strip.size === 0 ? 0 : strip.done / strip.size;
                const filled = index / MARKS < cut;
                return (
                  <View
                    key={index}
                    style={[
                      styles.mark,
                      { backgroundColor: filled ? theme.text.accent : theme.overlay.muted },
                    ]}
                  />
                );
              })}
            </View>
            <MeasureTrack ratio={strip.size === 0 ? 0 : strip.done / strip.size} />
            <Text style={[styles.status, { color: theme.text.secondary }]}>{statusLine(strip)}</Text>
          </RitualCard>

          <View style={styles.grid}>
            <Fact label="Отрезано" value={`${formatMeasure(strip.done)} см`} />
            <Fact
              label="Начало"
              value={format(strip.startsAt, 'd MMM yyyy', { locale: ru })}
            />
          </View>

          <Text style={[styles.copy, { color: theme.text.secondary }]}>
            Последние сто дней срока отмечают лентой. Каждый день она короче на сантиметр. Здесь
            лента укорачивается сама, от текущей минуты до дембеля.
            {strip.shortened
              ? ' Срок короче ста дней, поэтому лента равна всему сроку, а не ста сантиметрам.'
              : ''}
          </Text>
        </ScrollView>
      )}
    </RitualScreen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.fact,
        { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
      ]}
    >
      <Text style={[styles.factValue, { color: theme.text.primary }]}>{value}</Text>
      <Text style={[styles.factLabel, { color: theme.text.secondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: 120,
    gap: 16,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroText: {
    flex: 1,
  },
  heroValue: {
    fontFamily: typography.fontFamily.display,
    fontSize: 56,
    lineHeight: 60,
  },
  heroUnit: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    marginTop: 2,
  },
  marks: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 16,
    marginBottom: 10,
  },
  mark: {
    flex: 1,
    height: 18,
    borderRadius: 1,
  },
  status: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
  },
  grid: {
    flexDirection: 'row',
    gap: 10,
  },
  fact: {
    flex: 1,
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    padding: 14,
  },
  factValue: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  factLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginTop: 4,
  },
  copy: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    lineHeight: 22,
  },
});
