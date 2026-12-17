import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';

import { DatePicker } from '@/components/common/DatePicker';
import {
  MeasureTrack,
  QuoteLine,
  RitualCard,
  RitualIcon,
} from '@/components/rituals/RitualBits';
import { SegmentedControl } from '@/components/trackers/SegmentedControl';
import { layout, useAppTheme } from '@/theme';
import { formatCount } from '@/utils/inflection';
import { typography } from '@/theme/typography';
import {
  buildServicePicture,
  formatAhead,
  formatMeasure,
  formatWhole,
  type ServicePicture,
} from '@/utils/serviceRituals';

type SheetTab = 'today' | 'figures';

const TABS: { value: SheetTab; label: string }[] = [
  { value: 'today', label: 'Сегодня' },
  { value: 'figures', label: 'Цифры' },
];

interface ServiceFiguresSheetProps {
  visible: boolean;
  enlistment: Date;
  demobilization: Date;
  onClose: () => void;
  onOpenCentimeter: () => void;
  onOpenPack: () => void;
  onOpenMedals: () => void;
}

export function ServiceFiguresSheet({
  visible,
  enlistment,
  demobilization,
  onClose,
  onOpenCentimeter,
  onOpenPack,
  onOpenMedals,
}: ServiceFiguresSheetProps) {
  const theme = useAppTheme();
  const [tab, setTab] = useState<SheetTab>('today');
  const [now, setNow] = useState(() => new Date());
  const [previewAt, setPreviewAt] = useState(() => new Date());

  useEffect(() => {
    if (!visible) {
      return;
    }
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, [visible]);

  const picture = buildServicePicture(enlistment, demobilization, now);
  const preview = buildServicePicture(enlistment, demobilization, previewAt);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Закрыть" />
        <View style={[styles.sheet, { backgroundColor: theme.background.start }]}>
          <View style={[styles.handle, { backgroundColor: theme.overlay.border }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text.primary }]}>Служба</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Закрыть">
              <Feather name="x" size={22} color={theme.text.primary} />
            </Pressable>
          </View>
          <View style={styles.tabs}>
            <SegmentedControl options={TABS} value={tab} onChange={setTab} />
          </View>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {tab === 'today' ? (
              <TodayPane
                picture={picture}
                onOpenCentimeter={onOpenCentimeter}
                onOpenPack={onOpenPack}
                onOpenMedals={onOpenMedals}
              />
            ) : (
              <FiguresPane
                picture={picture}
                preview={preview}
                previewAt={previewAt}
                onPreview={setPreviewAt}
              />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function TodayPane({
  picture,
  onOpenCentimeter,
  onOpenPack,
  onOpenMedals,
}: {
  picture: ServicePicture;
  onOpenCentimeter: () => void;
  onOpenPack: () => void;
  onOpenMedals: () => void;
}) {
  const theme = useAppTheme();
  const { today, rank, routine } = picture;

  return (
    <View style={styles.stack}>
      <RitualCard>
        <View style={styles.row}>
          <RitualIcon name={rank.icon} color={theme.text.accent} size={28} />
          <View style={styles.flex}>
            <Text style={[styles.cardTitle, { color: theme.text.primary }]}>{rank.name}</Text>
            <Text style={[styles.body, { color: theme.text.secondary }]}>{rank.description}</Text>
          </View>
        </View>
        {rank.nextName && rank.nextAt ? (
          <View style={styles.rankNext}>
            <MeasureTrack ratio={rank.segment} />
            <Text style={[styles.meta, { color: theme.text.secondary }]}>
              Дальше «{rank.nextName}» через {formatAhead(rank.nextAt.getTime() - picture.now.getTime())}
            </Text>
          </View>
        ) : null}
      </RitualCard>

      <RitualCard>
        <Text style={[styles.kicker, { color: theme.text.secondary }]}>Сегодня</Text>
        {today.phase === 'before' ? (
          <Text style={[styles.cardTitle, { color: theme.text.primary }]}>
            До призыва {formatAhead(picture.start.getTime() - picture.now.getTime())}
          </Text>
        ) : today.phase === 'after' ? (
          <Text style={[styles.cardTitle, { color: theme.text.primary }]}>Срок закрыт</Text>
        ) : (
          <Text style={[styles.cardTitle, { color: theme.text.primary }]}>
            День {today.dayNumber} из {today.totalDays}
          </Text>
        )}
        <View style={styles.rankNext}>
          <MeasureTrack ratio={today.dayRatio} />
          <Text style={[styles.meta, { color: theme.text.secondary }]}>
            Эти сутки прошли на {Math.round(today.dayRatio * 100)}%
          </Text>
        </View>
      </RitualCard>

      <RitualCard>
        <Text style={[styles.kicker, { color: theme.text.secondary }]}>У него по распорядку</Text>
        {picture.phase === 'active' ? (
          <View style={styles.row}>
            <RitualIcon name={routine.currentIcon} color={theme.text.accent} size={26} />
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: theme.text.primary }]}>{routine.currentName}</Text>
              <Text style={[styles.body, { color: theme.text.secondary }]}>
                Дальше {routine.nextName.toLowerCase()} через{' '}
                {formatAhead(routine.nextAt.getTime() - picture.now.getTime())}
              </Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.body, { color: theme.text.secondary }]}>
            {picture.phase === 'before'
              ? 'Распорядок появится в день призыва.'
              : 'Распорядок остался там. Здесь уже дом.'}
          </Text>
        )}
      </RitualCard>

      {picture.nextMedal ? (
        <Pressable onPress={onOpenMedals} accessibilityRole="button" accessibilityLabel="Открыть медали">
          <RitualCard>
            <Text style={[styles.kicker, { color: theme.text.secondary }]}>Следующая медаль</Text>
            <View style={styles.row}>
              <RitualIcon name={picture.nextMedal.icon} color={theme.text.accent} size={24} />
              <View style={styles.flex}>
                <Text style={[styles.cardTitle, { color: theme.text.primary }]}>
                  {picture.nextMedal.title}
                </Text>
                <Text style={[styles.body, { color: theme.text.secondary }]}>
                  через {formatAhead(picture.nextMedal.at.getTime() - picture.now.getTime())}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={theme.text.secondary} />
            </View>
          </RitualCard>
        </Pressable>
      ) : null}

      <View style={styles.links}>
        <LinkButton
          icon="content-cut"
          title="Сантиметр"
          hint={`${formatMeasure(picture.centimeter.left)} см`}
          onPress={onOpenCentimeter}
        />
        <LinkButton
          icon="layers-outline"
          title="Пачка"
          hint={`${formatMeasure(picture.pack.left)} лист.`}
          onPress={onOpenPack}
        />
      </View>

      <QuoteLine seedIndex={picture.quoteIndex} />
    </View>
  );
}

function FiguresPane({
  picture,
  preview,
  previewAt,
  onPreview,
}: {
  picture: ServicePicture;
  preview: ServicePicture;
  previewAt: Date;
  onPreview: (date: Date) => void;
}) {
  const theme = useAppTheme();
  const caption =
    picture.phase === 'before'
      ? 'До дня призыва'
      : picture.phase === 'after'
        ? 'Срок закрыт'
        : 'Отслужено и ещё впереди';

  return (
    <View style={styles.stack}>
      <Text style={[styles.kicker, { color: theme.text.secondary }]}>{caption}</Text>
      <RitualCard>
        <View style={styles.unitHead}>
          <Text style={[styles.unitLabel, { color: theme.text.secondary }]} />
          <Text style={[styles.unitHeadText, { color: theme.text.accent }]}>Прошло</Text>
          <Text style={[styles.unitHeadText, { color: theme.text.secondary }]}>Осталось</Text>
        </View>
        {picture.units.map((row) => {
          const total = row.passed + row.left;
          return (
            <View key={row.label} style={styles.unitBlock}>
              <View style={styles.unitHead}>
                <Text style={[styles.unitLabel, { color: theme.text.primary }]}>{row.label}</Text>
                <Text
                  style={[styles.unitValue, { color: theme.text.primary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatWhole(row.passed)}
                </Text>
                <Text
                  style={[styles.unitValue, { color: theme.text.secondary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatWhole(row.left)}
                </Text>
              </View>
              <MeasureTrack ratio={total === 0 ? 0 : row.passed / total} />
            </View>
          );
        })}
      </RitualCard>

      {picture.fun.length > 0 ? (
        <View style={styles.funGrid}>
          {picture.fun.map((item) => (
            <View
              key={item.label}
              style={[
                styles.funCard,
                { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
              ]}
            >
              <RitualIcon name={item.icon} color={theme.text.accent} size={18} />
              <Text style={[styles.funValue, { color: theme.text.primary }]}>{formatWhole(item.value)}</Text>
              <Text style={[styles.funLabel, { color: theme.text.secondary }]}>{item.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[styles.section, { color: theme.text.primary }]}>Когда будет процент</Text>
      <RitualCard>
        {picture.milestones.map((mark) => (
          <View key={mark.label} style={styles.markRow}>
            <RitualIcon
              name={mark.reached ? 'check' : 'circle-outline'}
              color={mark.isNext ? theme.text.accent : theme.text.secondary}
              size={16}
            />
            <Text style={[styles.markLabel, { color: theme.text.primary }]}>{mark.label}</Text>
            <Text style={[styles.markDate, { color: theme.text.secondary }]}>
              {format(mark.at, 'd MMM yyyy', { locale: ru })}
            </Text>
          </View>
        ))}
      </RitualCard>

      <Text style={[styles.section, { color: theme.text.primary }]}>На другую дату</Text>
      <RitualCard>
        <DatePicker label="Момент" value={previewAt} onChange={onPreview} appearance="settings" />
        <View style={styles.previewGrid}>
          <PreviewFact label="Пройдено" value={`${formatMeasure(preview.ratio * 100)}%`} />
          <PreviewFact
            label={preview.phase === 'after' ? 'После' : 'Осталось'}
            value={
              preview.phase === 'after'
                ? formatAhead(preview.now.getTime() - preview.end.getTime())
                : preview.phase === 'before'
                  ? formatAhead(preview.start.getTime() - preview.now.getTime())
                  : formatCount(preview.daysLeft, 'day')
            }
          />
          <PreviewFact label="Звание" value={preview.rank.name} />
        </View>
      </RitualCard>
    </View>
  );
}

function LinkButton({
  icon,
  title,
  hint,
  onPress,
}: {
  icon: string;
  title: string;
  hint: string;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      style={[styles.link, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <RitualIcon name={icon} color={theme.text.primary} size={20} />
      <View style={styles.flex}>
        <Text style={[styles.linkTitle, { color: theme.text.primary }]}>{title}</Text>
        <Text style={[styles.meta, { color: theme.text.secondary }]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

function PreviewFact({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();
  return (
    <View style={styles.previewFact}>
      <Text style={[styles.funValue, { color: theme.text.primary }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.funLabel, { color: theme.text.secondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: layout.cardBorderRadius,
    borderTopRightRadius: layout.cardBorderRadius,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    paddingTop: 12,
  },
  title: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 22,
  },
  tabs: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 12,
  },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 16,
    paddingBottom: 36,
  },
  stack: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flex: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 18,
  },
  body: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
  kicker: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginBottom: 6,
  },
  meta: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginTop: 6,
  },
  rankNext: {
    marginTop: 12,
    gap: 6,
  },
  links: {
    flexDirection: 'row',
    gap: 10,
  },
  link: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    padding: 12,
  },
  linkTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  unitHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unitLabel: {
    flex: 1.2,
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  unitHeadText: {
    width: 72,
    textAlign: 'right',
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  unitValue: {
    width: 72,
    textAlign: 'right',
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 14,
  },
  unitBlock: {
    marginTop: 10,
    gap: 6,
  },
  funGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  funCard: {
    width: '31%',
    flexGrow: 1,
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  funValue: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  funLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  section: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
    marginTop: 4,
  },
  markRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  markLabel: {
    width: 64,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 14,
  },
  markDate: {
    flex: 1,
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
  },
  previewGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  previewFact: {
    flex: 1,
  },
});
