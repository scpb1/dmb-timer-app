import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';

import { DatePicker } from '@/components/common/DatePicker';
import {
  MeasureTrack,
  RitualCard,
  RitualIcon,
} from '@/components/rituals/RitualBits';
import { SegmentedControl } from '@/components/common/SegmentedControl';
import { layout, useAppTheme } from '@/theme';
import { formatCount, inflect, type InflectableNoun } from '@/utils/inflection';
import { typography } from '@/theme/typography';
import {
  buildServicePicture,
  formatAhead,
  formatMeasure,
  formatWhole,
  type RankStep,
  type RankView,
  type ServicePicture,
  type UnitId,
  type UnitRow,
} from '@/utils/serviceRituals';

type SheetTab = 'today' | 'figures';

const TABS: { value: SheetTab; label: string }[] = [
  { value: 'today', label: 'Сегодня' },
  { value: 'figures', label: 'Цифры' },
];

const UNIT_NOUN: Record<UnitId, InflectableNoun> = {
  months: 'month',
  weeks: 'week',
  days: 'day',
  hours: 'hour',
  minutes: 'minute',
  seconds: 'second',
};

interface ServiceFiguresSheetProps {
  visible: boolean;
  enlistment: Date;
  demobilization: Date;
  onClose: () => void;
}

export function ServiceFiguresSheet({
  visible,
  enlistment,
  demobilization,
  onClose,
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
    const id = setInterval(() => setNow(new Date()), tab === 'figures' ? 1000 : 30_000);
    return () => clearInterval(id);
  }, [visible, tab]);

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
              <TodayPane picture={picture} />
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

function rankWhen(step: RankStep): string {
  if (step.isCurrent) {
    return 'сейчас';
  }
  return `${step.reached ? '' : 'с '}${format(step.at, 'd MMM yyyy', { locale: ru })}`.trim();
}

function RankLadder({ rank }: { rank: RankView }) {
  const theme = useAppTheme();

  return (
    <View style={styles.ladder}>
      {rank.ladder.map((step) => {
        const color = step.isCurrent
          ? theme.text.accent
          : step.reached
            ? theme.text.primary
            : theme.text.secondary;
        return (
          <View key={step.id} style={styles.ladderRow}>
            <RitualIcon
              name={step.isCurrent ? 'circle' : step.reached ? 'check' : 'circle-outline'}
              color={color}
              size={14}
            />
            <Text style={[styles.ladderName, { color }]}>{step.name}</Text>
            <Text style={[styles.ladderWhen, { color: theme.text.secondary }]}>{rankWhen(step)}</Text>
          </View>
        );
      })}
    </View>
  );
}

function TodayPane({ picture }: { picture: ServicePicture }) {
  const theme = useAppTheme();
  const { rank, routine } = picture;

  return (
    <View style={styles.stack}>
      <RitualCard>
        <Text style={[styles.kicker, { color: theme.text.secondary }]}>Звание</Text>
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
        <RankLadder rank={rank} />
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
    </View>
  );
}

function unitAmount(value: number, id: UnitId): number {
  if (id === 'seconds') {
    return Math.max(0, Math.floor(value));
  }
  return Math.round(value);
}

function UnitColumn({
  title,
  units,
  side,
  accent,
}: {
  title: string;
  units: UnitRow[];
  side: 'passed' | 'left';
  accent?: boolean;
}) {
  const theme = useAppTheme();
  const rows = units.filter((row) => row.id !== 'days');
  const titleColor = accent ? theme.text.accent : theme.text.secondary;
  const valueColor = accent ? theme.text.accent : theme.text.primary;

  return (
    <View style={styles.unitCol}>
      <RitualCard>
        <Text style={[styles.unitTitle, { color: titleColor }]}>{title}</Text>
        {rows.map((row, index) => {
          const amount = unitAmount(row[side], row.id);
          return (
            <View key={row.id}>
              {index > 0 ? (
                <View style={[styles.unitRule, { backgroundColor: theme.overlay.border }]} />
              ) : null}
              <View style={styles.unitRow}>
                <Text
                  style={[styles.unitValue, { color: valueColor }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatWhole(amount)}
                </Text>
                <Text style={[styles.unitLabel, { color: theme.text.secondary }]}>
                  {inflect(amount, UNIT_NOUN[row.id])}
                </Text>
              </View>
            </View>
          );
        })}
      </RitualCard>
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
      <View style={styles.split}>
        <UnitColumn title="Прошло" units={picture.units} side="passed" accent />
        <UnitColumn title="Осталось" units={picture.units} side="left" />
      </View>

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
  ladder: {
    marginTop: 16,
    gap: 8,
  },
  ladderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ladderName: {
    flex: 1,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 14,
  },
  ladderWhen: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  split: {
    flexDirection: 'row',
    gap: 10,
  },
  unitCol: {
    flex: 1,
  },
  unitTitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginBottom: 4,
    textAlign: 'center',
  },
  unitRow: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  unitRule: {
    height: StyleSheet.hairlineWidth,
  },
  unitValue: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  unitLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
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
  previewGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  previewFact: {
    flex: 1,
  },
});
