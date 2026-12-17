import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { ScreenPageTabs } from '@/components/common/ScreenPageTabs';
import {
  MeasureTrack,
  QuoteLine,
  RitualCard,
  RitualIcon,
  RitualLoading,
  RitualMissingDates,
  RitualScreen,
} from '@/components/rituals/RitualBits';
import { SegmentedControl } from '@/components/trackers/SegmentedControl';
import { useServicePicture } from '@/hooks/useServicePicture';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { formatAhead, type MedalView } from '@/utils/serviceRituals';

type MedalFilter = 'all' | 'ahead' | 'earned';

const FILTERS: { value: MedalFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'earned', label: 'Уже' },
  { value: 'ahead', label: 'Дальше' },
];

function medalWhen(medal: MedalView): string {
  if (medal.id === 'last-hour') {
    return format(medal.at, 'd MMMM, HH:mm', { locale: ru });
  }
  return format(medal.at, 'd MMMM yyyy', { locale: ru });
}

export function MedalsScreen() {
  const theme = useAppTheme();
  const { isLoading, picture } = useServicePicture();
  const [filter, setFilter] = useState<MedalFilter>('all');

  const visible = useMemo(() => {
    if (!picture) {
      return [];
    }
    if (filter === 'earned') {
      return picture.medals.filter((medal) => medal.earned);
    }
    if (filter === 'ahead') {
      return picture.medals.filter((medal) => !medal.earned);
    }
    return picture.medals;
  }, [filter, picture]);

  return (
    <RitualScreen
      title="Медали"
      tabs={
        picture ? (
          <ScreenPageTabs>
            <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} />
          </ScreenPageTabs>
        ) : null
      }
    >
      {isLoading ? (
        <RitualLoading />
      ) : !picture ? (
        <RitualMissingDates />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <RitualCard>
            <Text style={[styles.count, { color: theme.text.primary }]}>
              <Text style={{ color: theme.text.accent }}>{picture.earnedMedalCount}</Text>
              <Text style={{ color: theme.text.secondary }}> из {picture.medals.length}</Text>
            </Text>
            <Text style={[styles.rankLine, { color: theme.text.secondary }]}>
              {picture.rank.waiting ? picture.rank.name : `Сейчас звание «${picture.rank.name}»`}
            </Text>
            <MeasureTrack
              ratio={picture.medals.length === 0 ? 0 : picture.earnedMedalCount / picture.medals.length}
            />
          </RitualCard>

          {picture.nextMedal ? (
            <RitualCard>
              <Text style={[styles.kicker, { color: theme.text.secondary }]}>Следующая</Text>
              <View style={styles.medalRow}>
                <RitualIcon name={picture.nextMedal.icon} color={theme.text.accent} size={26} />
                <View style={styles.medalText}>
                  <Text style={[styles.medalTitle, { color: theme.text.primary }]}>
                    {picture.nextMedal.title}
                  </Text>
                  <Text style={[styles.medalMeta, { color: theme.text.secondary }]}>
                    {medalWhen(picture.nextMedal)} · через {formatAhead(picture.nextMedal.at.getTime() - picture.now.getTime())}
                  </Text>
                </View>
              </View>
            </RitualCard>
          ) : null}

          <View style={styles.list}>
            {visible.length === 0 ? (
              <Text style={[styles.note, { color: theme.text.secondary }]}>
                {filter === 'earned' ? 'Пока ни одной.' : 'Впереди медалей нет.'}
              </Text>
            ) : null}
            {visible.map((medal) => (
              <View
                key={medal.id}
                style={[
                  styles.row,
                  { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                ]}
              >
                <RitualIcon
                  name={medal.earned ? medal.icon : 'lock-outline'}
                  color={medal.earned ? theme.text.accent : theme.text.secondary}
                  size={22}
                />
                <View style={styles.medalText}>
                  <Text style={[styles.medalTitle, { color: theme.text.primary }]}>{medal.title}</Text>
                  <Text style={[styles.medalMeta, { color: theme.text.secondary }]}>
                    {medal.description}
                  </Text>
                  <Text style={[styles.medalMeta, { color: theme.text.secondary }]}>
                    {medal.earned ? 'Уже · ' : ''}
                    {medalWhen(medal)}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <QuoteLine seedIndex={picture.quoteIndex} />

          <Text style={[styles.note, { color: theme.text.secondary }]}>
            Медали выдаются сами, по датам срока. Напоминание придёт, если в настройках таймера
            включены уведомления.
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
    gap: 14,
  },
  count: {
    fontFamily: typography.fontFamily.display,
    fontSize: 42,
    lineHeight: 46,
  },
  rankLine: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    marginTop: 4,
    marginBottom: 12,
  },
  kicker: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginBottom: 8,
  },
  medalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  medalText: {
    flex: 1,
  },
  medalTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  medalMeta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    marginTop: 2,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  note: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    lineHeight: 18,
  },
});
