import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import {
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

function statusLine(strip: StripView): string {
  if (strip.status === 'done') {
    return 'Пачка пустая. Он дома.';
  }
  if (strip.status === 'before-service') {
    return 'Пачку соберёте, когда служба начнётся.';
  }
  if (strip.status === 'waiting') {
    return `Собирать с ${format(strip.startsAt, 'd MMMM', { locale: ru })}.`;
  }
  if (strip.nextPieceInMs == null) {
    return 'Верхний листок уже тонкий.';
  }
  return `Следующий листок через ${formatAhead(strip.nextPieceInMs)}.`;
}

export function PackScreen() {
  const theme = useAppTheme();
  const { isLoading, picture } = useServicePicture();
  const strip = picture?.pack;

  return (
    <RitualScreen title="Пачка">
      {isLoading ? (
        <RitualLoading />
      ) : !picture || !strip ? (
        <RitualMissingDates />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <RitualCard>
            <View style={styles.heroRow}>
              <View>
                <Text style={[styles.heroValue, { color: theme.text.accent }]}>
                  {formatMeasure(strip.left)}
                </Text>
                <Text style={[styles.heroUnit, { color: theme.text.secondary }]}>
                  листков в пачке
                </Text>
              </View>
              <RitualIcon name="layers-outline" color={theme.text.accent} size={32} />
            </View>
            {strip.status === 'done' ? null : (
              <View style={styles.stack}>
                {Array.from(
                  { length: strip.status === 'active' ? Math.max(1, Math.ceil(strip.left)) : strip.size },
                  (_, index) => {
                    const fraction = strip.left % 1;
                    const partial = strip.status === 'active' && index === 0 && fraction > 0.02;
                    const width = partial ? Math.max(12, Math.round(fraction * 100)) : 100;
                    return (
                      <View
                        key={index}
                        style={[
                          styles.leaf,
                          {
                            backgroundColor:
                              strip.status === 'active' ? theme.text.accent : theme.overlay.muted,
                            width: `${width}%`,
                          },
                        ]}
                      />
                    );
                  },
                )}
              </View>
            )}
            <Text style={[styles.status, { color: theme.text.secondary }]}>{statusLine(strip)}</Text>
          </RitualCard>

          <Text style={[styles.copy, { color: theme.text.secondary }]}>
            Пачка — последний месяц, собранный в листки. Их тридцать. Каждый день снимается один,
            верхний. Сантиметр длинный и висит. Пачка умещается в руке. Когда листков не остаётся,
            он дома.
            {strip.shortened
              ? ' Срок короче месяца, поэтому в пачке столько листков, сколько дней службы.'
              : ''}
          </Text>
        </ScrollView>
      )}
    </RitualScreen>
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
  stack: {
    marginTop: 18,
    gap: 3,
  },
  leaf: {
    height: 7,
    borderRadius: 1,
    alignSelf: 'flex-start',
  },
  status: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 14,
  },
  copy: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    lineHeight: 22,
  },
});
