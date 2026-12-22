import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type FlatListProps,
} from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';

import { DiaryListSkeleton } from '@/components/diary/DiaryListSkeleton';
import { MoodTags } from '@/components/trackers/MoodTags';
import type { DiaryListItem } from '@/types/diary';
import type { DddCountMode } from '@/types/timer';
import { getMoodMeta } from '@/types/trackers';
import { diaryEntryCountLabel } from '@/utils/diaryContent';
import { tryParseDateKey } from '@/utils/meetingTime';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface DiaryPersonalFeedProps {
  entries: DiaryListItem[];
  isLoading: boolean;
  loadFailed: boolean;
  enlistmentDate?: Date | null;
  demobilizationDate?: Date | null;
  dddCountMode?: DddCountMode;
  onOpen: (date: string) => void;
  onRetry: () => void;
  header?: ReactNode;
  listExtraData?: unknown;
  bindList: (props: FlatListProps<DiaryListItem>) => FlatListProps<DiaryListItem>;
}

function formatEntryDate(stamp: string): string {
  const parsed = tryParseDateKey(stamp);
  return parsed ? format(parsed, 'd MMMM yyyy', { locale: ru }) : stamp;
}

function matchesPersonalEntry(
  entry: DiaryListItem,
  needle: string,
  demobilizationDate: Date | null,
  enlistmentDate: Date | null,
  dddCountMode: DddCountMode,
): boolean {
  if (entry.preview.toLowerCase().includes(needle)) {
    return true;
  }
  if (entry.entryDate.toLowerCase().includes(needle)) {
    return true;
  }
  if (formatEntryDate(entry.entryDate).toLowerCase().includes(needle)) {
    return true;
  }
  const countLabel = diaryEntryCountLabel(
    entry.entryDate,
    demobilizationDate,
    enlistmentDate,
    dddCountMode,
  );
  if (countLabel?.toLowerCase().includes(needle)) {
    return true;
  }
  if (entry.tags.some((tag) => tag.toLowerCase().includes(needle) || `#${tag}`.toLowerCase().includes(needle))) {
    return true;
  }
  return entry.moods.some((mood) => getMoodMeta(mood)?.label.toLowerCase().includes(needle));
}

const PersonalRow = memo(function PersonalRow({
  entry,
  isLast,
  dddLabel,
  onOpen,
}: {
  entry: DiaryListItem;
  isLast: boolean;
  dddLabel: string | null;
  onOpen: (date: string) => void;
}) {
  const theme = useAppTheme();
  const dateLabel = formatEntryDate(entry.entryDate);
  const accessibilityLabel = dddLabel ? `Запись ${dateLabel} · ${dddLabel}` : `Запись ${dateLabel}`;

  return (
    <Pressable
      onPress={() => onOpen(entry.entryDate)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.row,
        isLast ? null : { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.overlay.border },
      ]}
    >
      <Text style={[styles.date, { color: theme.text.primary }]}>
        <Text style={styles.dateMonth}>{dateLabel}</Text>
        {dddLabel ? ` · ${dddLabel}` : ''}
      </Text>
      {entry.tags.length > 0 ? (
        <Text style={[styles.tags, { color: theme.text.secondary }]} numberOfLines={1}>
          {entry.tags.map((tag) => `#${tag}`).join('  ')}
        </Text>
      ) : null}
      {entry.moods.length > 0 ? <MoodTags moods={entry.moods} compact /> : null}
      {entry.preview ? (
        <Text style={[styles.preview, { color: theme.text.primary }]} numberOfLines={2}>
          {entry.preview}
        </Text>
      ) : null}
    </Pressable>
  );
});

export function DiaryPersonalFeed({
  entries,
  isLoading,
  loadFailed,
  enlistmentDate = null,
  demobilizationDate = null,
  dddCountMode = 'calendar',
  onOpen,
  onRetry,
  header,
  listExtraData,
  bindList,
}: DiaryPersonalFeedProps) {
  const theme = useAppTheme();
  const [query, setQuery] = useState('');
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const openDate = useCallback((date: string) => {
    onOpenRef.current(date);
  }, []);

  const visibleEntries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return entries;
    }
    return entries.filter((entry) =>
      matchesPersonalEntry(entry, needle, demobilizationDate, enlistmentDate, dddCountMode),
    );
  }, [dddCountMode, demobilizationDate, enlistmentDate, entries, query]);

  const enlistmentTime = enlistmentDate?.getTime() ?? null;
  const demobilizationTime = demobilizationDate?.getTime() ?? null;
  const listStamp = useMemo(
    () => ({ listExtraData, enlistmentTime, demobilizationTime, dddCountMode }),
    [dddCountMode, demobilizationTime, enlistmentTime, listExtraData],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: DiaryListItem; index: number }) => {
      const countLabel = diaryEntryCountLabel(
        item.entryDate,
        demobilizationDate,
        enlistmentDate,
        dddCountMode,
      );
      return (
        <PersonalRow
          entry={item}
          isLast={index === visibleEntries.length - 1}
          dddLabel={countLabel}
          onOpen={openDate}
        />
      );
    },
    [dddCountMode, demobilizationDate, enlistmentDate, openDate, visibleEntries.length],
  );

  const empty = isLoading ? (
    <DiaryListSkeleton variant="personal" />
  ) : loadFailed ? (
    <View style={styles.message}>
      <Text style={[styles.messageText, { color: theme.text.primary }]}>Не удалось загрузить записи</Text>
      <Pressable onPress={onRetry} accessibilityRole="button">
        <Text style={[styles.retry, { color: theme.text.accent }]}>Повторить</Text>
      </Pressable>
    </View>
  ) : entries.length === 0 ? (
    <Text style={[styles.empty, { color: theme.text.secondary }]}>Пока нет записей</Text>
  ) : (
    <Text style={[styles.empty, { color: theme.text.secondary }]}>Ничего не нашлось</Text>
  );

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.searchWrap,
          { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
        ]}
      >
        <Feather name="search" size={16} color={theme.text.secondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Поиск..."
          placeholderTextColor={theme.input.placeholder}
          style={[styles.searchInput, { color: theme.text.primary }]}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <FlatList
        {...bindList({
          style: styles.list,
          data: visibleEntries,
          keyExtractor: (item) => item.id,
          renderItem,
          ListHeaderComponent: header ? <View style={styles.header}>{header}</View> : null,
          extraData: listStamp,
          ListEmptyComponent: empty,
          contentContainerStyle: styles.content,
          showsVerticalScrollIndicator: false,
          keyboardShouldPersistTaps: 'handled',
          keyboardDismissMode: 'on-drag',
          initialNumToRender: 10,
          maxToRenderPerBatch: 8,
          windowSize: 7,
          updateCellsBatchingPeriod: 40,
          removeClippedSubviews: Platform.OS === 'android',
        })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: layout.screenPadding,
  },
  searchWrap: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  searchInput: {
    flex: 1,
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    padding: 0,
    margin: 0,
    ...Platform.select({
      android: { includeFontPadding: false, textAlignVertical: 'center' },
      default: {},
    }),
  },
  list: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  header: {
    marginBottom: 4,
  },
  empty: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    paddingVertical: 12,
  },
  message: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 12,
  },
  messageText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    textAlign: 'center',
  },
  retry: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  row: {
    paddingVertical: 14,
    gap: 6,
  },
  date: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  dateMonth: {
    textTransform: 'capitalize',
  },
  tags: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
  },
  preview: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    lineHeight: 20,
  },
});
