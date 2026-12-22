import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type CellRendererProps,
  type FlatListProps,
} from 'react-native';
import { Feather } from '@expo/vector-icons';

import { DiaryListSkeleton } from '@/components/diary/DiaryListSkeleton';
import { EnvelopeCard } from '@/components/diary/EnvelopeCard';
import type { DiaryListItem } from '@/types/diary';
import { letterOpenState, type LetterOpenState } from '@/utils/diaryMeta';
import { pluralize } from '@/utils/inflection';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface DiaryLettersPanelProps {
  entries: DiaryListItem[];
  isLoading: boolean;
  loadFailed: boolean;
  sealedCount: number;
  afterDemobilization: boolean;
  resolveTitle: (themeId: string) => string | undefined;
  onOpen: (entry: DiaryListItem, state: LetterOpenState) => void;
  onCreate: () => void;
  onRetry: () => void;
  footer?: ReactNode;
  bindList: (props: FlatListProps<DiaryListItem>) => FlatListProps<DiaryListItem>;
}

const SEALED_STACK_OVERLAP = 36;
const DRAFT_STACK_OVERLAP = 130;
const SEALED_DRAFT_STACK_OVERLAP = 100;

function stackOverlapBetween(prev: DiaryListItem, entry: DiaryListItem): number {
  if (!prev.sealed && !entry.sealed) {
    return DRAFT_STACK_OVERLAP;
  }
  if (prev.sealed !== entry.sealed) {
    return SEALED_DRAFT_STACK_OVERLAP;
  }
  return SEALED_STACK_OVERLAP;
}

const TILT_MAX_DEG = 2.6;
const SHIFT_MAX_PX = 10;

const TILT_STATES = Array.from(
  { length: 10 },
  (_, index) => -TILT_MAX_DEG + (2 * TILT_MAX_DEG * index) / 9,
);

const SHIFT_STATES = Array.from(
  { length: 6 },
  (_, index) => -SHIFT_MAX_PX + (2 * SHIFT_MAX_PX * index) / 5,
);

/** Наклоны не по возрастанию: скачет между левой и правой стороной. */
const TILT_PATTERN = [0, 7, 3, 9, 1, 6, 4, 8, 2, 5] as const;
/** Сдвиги по X тоже вразнобой, период другой — вместе с наклоном даёт паттерн. */
const SHIFT_PATTERN = [3, 0, 5, 1, 4, 2] as const;

function stackPose(index: number): { tilt: number; shift: number } {
  return {
    tilt: TILT_STATES[TILT_PATTERN[index % TILT_PATTERN.length]],
    shift: SHIFT_STATES[SHIFT_PATTERN[index % SHIFT_PATTERN.length]],
  };
}

function LetterCell({ children, style, index, onLayout }: CellRendererProps<DiaryListItem>) {
  return (
    <View onLayout={onLayout} style={[style, styles.cell, { zIndex: index }]}>
      {children}
    </View>
  );
}

const LetterStackItem = memo(function LetterStackItem({
  title,
  sealed,
  index,
  overlap,
  onPress,
}: {
  title: string;
  sealed: boolean;
  index: number;
  overlap: number;
  onPress: () => void;
}) {
  const pose = stackPose(index);

  return (
    <View
      style={[
        styles.stackItem,
        index > 0 ? { marginTop: -overlap } : null,
        { transform: [{ translateX: pose.shift }, { rotate: `${pose.tilt}deg` }] },
      ]}
    >
      <EnvelopeCard title={title} isSealed={sealed} onPress={onPress} />
    </View>
  );
});

export function DiaryLettersPanel({
  entries,
  isLoading,
  loadFailed,
  sealedCount,
  afterDemobilization,
  resolveTitle,
  onOpen,
  onCreate,
  onRetry,
  footer,
  bindList,
}: DiaryLettersPanelProps) {
  const theme = useAppTheme();
  const [query, setQuery] = useState('');
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const afterRef = useRef(afterDemobilization);
  afterRef.current = afterDemobilization;

  const draftCount = entries.filter((entry) => !entry.sealed).length;

  const counterLabel = useMemo(() => {
    if (isLoading && entries.length === 0) {
      return 'Запечатано писем: …';
    }
    const base = `Запечатано писем: ${sealedCount}`;
    if (draftCount === 0) {
      return base;
    }
    const draftPart = pluralize(draftCount, 'черновик', 'черновика', 'черновиков');
    return `${base} (+${draftCount} ${draftPart})`;
  }, [draftCount, entries.length, isLoading, sealedCount]);

  const visibleEntries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return entries;
    }
    return entries.filter((entry) => {
      const title = (entry.themeId && resolveTitle(entry.themeId)?.trim()) || 'Письмо';
      return title.toLowerCase().includes(needle);
    });
  }, [entries, query, resolveTitle]);

  const openEntry = useCallback((entry: DiaryListItem) => {
    onOpenRef.current(entry, letterOpenState(entry.sealed, afterRef.current));
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: DiaryListItem; index: number }) => {
      const prev = index > 0 ? visibleEntries[index - 1] : undefined;
      const title = (item.themeId && resolveTitle(item.themeId)?.trim()) || 'Письмо';
      return (
        <LetterStackItem
          title={title}
          sealed={item.sealed}
          index={index}
          overlap={prev ? stackOverlapBetween(prev, item) : 0}
          onPress={() => openEntry(item)}
        />
      );
    },
    [openEntry, resolveTitle, visibleEntries],
  );

  const empty = isLoading ? (
    <DiaryListSkeleton variant="letters" />
  ) : loadFailed ? (
    <View style={styles.message}>
      <Text style={[styles.messageText, { color: theme.text.primary }]}>Не удалось загрузить письма</Text>
      <Pressable onPress={onRetry} accessibilityRole="button">
        <Text style={[styles.retry, { color: theme.text.accent }]}>Повторить</Text>
      </Pressable>
    </View>
  ) : entries.length === 0 ? (
    <Text style={[styles.empty, { color: theme.text.secondary }]}>Пока нет писем</Text>
  ) : (
    <Text style={[styles.empty, { color: theme.text.secondary }]}>Ничего не нашлось</Text>
  );

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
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
        <Pressable
          style={[
            styles.addIconButton,
            { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
          ]}
          onPress={onCreate}
          accessibilityRole="button"
          accessibilityLabel="Новое письмо"
        >
          <Feather name="plus" size={22} color={theme.text.primary} />
        </Pressable>
      </View>

      <Text style={[styles.counter, { color: theme.input.placeholder }]}>{counterLabel}</Text>

      <FlatList
        {...bindList({
          style: styles.list,
          data: visibleEntries,
          keyExtractor: (item) => item.id,
          renderItem,
          CellRendererComponent: LetterCell,
          ListEmptyComponent: empty,
          ListFooterComponent: footer ? <View style={styles.footer}>{footer}</View> : null,
          extraData: resolveTitle,
          contentContainerStyle: styles.content,
          showsVerticalScrollIndicator: false,
          keyboardShouldPersistTaps: 'handled',
          keyboardDismissMode: 'on-drag',
          initialNumToRender: 5,
          maxToRenderPerBatch: 3,
          windowSize: 3,
          updateCellsBatchingPeriod: 40,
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
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  searchWrap: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 12,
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
  addIconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 1,
  },
  counter: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    marginBottom: 8,
  },
  list: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
    flexGrow: 1,
  },
  cell: {
    overflow: 'visible',
  },
  /** Чуть уже строки — запас под наклон и сдвиг без обрезки по краям списка. */
  stackItem: {
    width: '95%',
    alignSelf: 'center',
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
  footer: {
    marginTop: 8,
  },
});
