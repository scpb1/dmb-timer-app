import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { format } from 'date-fns';
import { Feather } from '@expo/vector-icons';

import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ScreenPageTabs } from '@/components/common/ScreenPageTabs';
import { SegmentedControl } from '@/components/common/SegmentedControl';
import { FEATURES } from '@/constants';
import { DiaryLettersPanel } from '@/components/diary/DiaryLettersPanel';
import { DiaryListSkeleton } from '@/components/diary/DiaryListSkeleton';
import { DiaryPersonalFeed } from '@/components/diary/DiaryPersonalFeed';
import { LetterBookExportModal } from '@/components/diary/LetterBookExportModal';
import { SandboxModeBanner } from '@/components/common/SandboxModeBanner';
import { TrackerCalendar, type DiaryDayMarks } from '@/components/common/TrackerCalendar';
import { ScreenScrollFadeChrome } from '@/components/common/ScreenScrollFadeChrome';
import { useScreenBottomFadeScroll } from '@/hooks/useScreenBottomFadeScroll';
import { useDatabaseProfile } from '@/hooks/useDatabaseProfile';
import { useDiaryEntries, useLetterListTitles } from '@/hooks/useDiary';
import { useDiaryServiceMarks } from '@/hooks/useDiaryServiceMarks';
import { getDiaryLockPresence, type DiaryLockPresence } from '@/services/diaryLock';
import { unlockDiarySession, useDiarySessionUnlocked } from '@/services/diarySession';
import { DiaryLockScreen } from '@/screens/diary/DiaryLockScreen';
import { resetScreenBottomFade } from '@/utils/screenBottomFade';
import { resetScreenTopFade } from '@/utils/screenTopFade';
import { resolveDiaryDateStamp } from '@/utils/diaryContent';
import { countSealedLetters } from '@/utils/diaryMeta';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { DiaryListItem } from '@/types/diary';
import type { DiaryHomeTab, DiaryStackParamList } from '@/types/navigation';

interface DiaryHomeScreenProps {
  navigation: StackNavigationProp<DiaryStackParamList, 'DiaryHome'>;
}

const TAB_OPTIONS = [
  { value: 'personal' as const, label: 'Дневник' },
  { value: 'letters' as const, label: 'Для него' },
];

function stampFromDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** Хаб дневника: личные записи и письма */
export function DiaryHomeScreen({ navigation }: DiaryHomeScreenProps) {
  const theme = useAppTheme();
  const [activeTab, setActiveTab] = useState<DiaryHomeTab>('personal');
  const [bookVisible, setBookVisible] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [lockPresence, setLockPresence] = useState<DiaryLockPresence | null>(null);
  const sessionUnlocked = useDiarySessionUnlocked();
  const databaseProfile = useDatabaseProfile();
  const { picture, enlistmentDate, demobilizationDate, dddCountMode } = useDiaryServiceMarks();
  const afterDemobilization = picture?.phase === 'after';
  const personalUnlocked =
    lockPresence === 'disabled' || (lockPresence === 'enabled' && sessionUnlocked);
  const personalLocked = lockPresence === 'enabled' && !sessionUnlocked;

  const personalList = useDiaryEntries('personal', activeTab === 'personal' && personalUnlocked);
  const reloadPersonalList = personalList.reload;
  const letterList = useDiaryEntries('letter', activeTab === 'letters');
  const resolveTitle = useLetterListTitles(letterList.entries);
  const { bindFlatList } = useScreenBottomFadeScroll({ trackTopFade: true });

  useEffect(() => {
    resetScreenBottomFade();
    resetScreenTopFade();
  }, [activeTab]);

  useFocusEffect(
    useCallback(() => {
      void getDiaryLockPresence().then(setLockPresence);
    }, []),
  );

  const personalMarks = useMemo(() => {
    const next: DiaryDayMarks = {};
    for (const entry of personalList.entries) {
      next[entry.entryDate] = {
        personal: true,
        personalMood: entry.moods[0],
      };
    }
    return next;
  }, [personalList.entries]);

  const sealedCount = useMemo(() => countSealedLetters(letterList.entries), [letterList.entries]);

  const openPersonal = useCallback(
    (date: string) => {
      navigation.navigate('PersonalDiary', { date: resolveDiaryDateStamp(date) });
    },
    [navigation],
  );

  const openLetter = useCallback(
    (entry: DiaryListItem, state: 'draft' | 'locked' | 'readable') => {
      if (state === 'locked') {
        Alert.alert('До дембеля', 'Письмо откроется после дембеля.');
        return;
      }
      if (!entry.themeId) {
        navigation.navigate('LetterTheme', { letterId: entry.id });
        return;
      }
      navigation.navigate('LetterEditor', { letterId: entry.id, themeId: entry.themeId });
    },
    [navigation],
  );

  const handleDayPress = useCallback(
    (date: Date) => {
      openPersonal(stampFromDate(date));
    },
    [openPersonal],
  );

  const calendarHeader = useMemo(
    () => (
      <>
        <Pressable
          onPress={() => {
            setCalendarOpen((open) => {
              if (!open) {
                void reloadPersonalList();
              }
              return !open;
            });
          }}
          style={styles.calendarToggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: calendarOpen }}
          accessibilityLabel="Календарь"
        >
          <Text style={[styles.calendarToggleText, { color: theme.text.primary }]}>Календарь</Text>
          <Feather
            name={calendarOpen ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={theme.text.primary}
          />
        </Pressable>
        {calendarOpen ? <TrackerCalendar kindMarks={personalMarks} onDayPress={handleDayPress} /> : null}
      </>
    ),
    [calendarOpen, handleDayPress, reloadPersonalList, personalMarks, theme.text.primary],
  );

  const personalBody = () => {
    if (!lockPresence) {
      return <DiaryListSkeleton variant="personal" padded />;
    }

    if (lockPresence === 'unknown') {
      return (
        <View style={styles.loader}>
          <Text style={[styles.errorText, { color: theme.text.primary }]}>Не удалось проверить защиту</Text>
          <Pressable onPress={() => void getDiaryLockPresence().then(setLockPresence)}>
            <Text style={[styles.retryText, { color: theme.text.accent }]}>Повторить</Text>
          </Pressable>
        </View>
      );
    }

    if (personalLocked) {
      return (
        <DiaryLockScreen
          embedded
          onUnlock={() => unlockDiarySession()}
          onCancel={() => setActiveTab('letters')}
        />
      );
    }

    return (
      <ScreenScrollFadeChrome>
        <DiaryPersonalFeed
          entries={personalList.entries}
          isLoading={personalList.isLoading}
          loadFailed={personalList.loadFailed}
          enlistmentDate={enlistmentDate}
          demobilizationDate={demobilizationDate}
          dddCountMode={dddCountMode}
          onOpen={openPersonal}
          onRetry={() => void personalList.reload()}
          header={calendarHeader}
          listExtraData={personalMarks}
          bindList={bindFlatList}
        />
      </ScreenScrollFadeChrome>
    );
  };

  const letterBookFooter = FEATURES.letterBookHomeEntry ? (
    <Pressable
      style={[styles.card, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
      onPress={() => setBookVisible(true)}
      accessibilityRole="button"
      accessibilityLabel="Книга писем"
    >
      <View style={[styles.iconWrap, { backgroundColor: theme.overlay.muted }]}>
        <Feather name="book" size={26} color={theme.text.primary} />
      </View>
      <View style={styles.cardText}>
        <Text style={[styles.cardTitle, { color: theme.text.primary }]}>Книга писем</Text>
        <Text style={[styles.cardHint, { color: theme.text.secondary }]}>
          Собрать PDF для него — три макета на выбор
        </Text>
      </View>
      <Feather name="chevron-right" size={22} color={theme.text.secondary} />
    </Pressable>
  ) : null;

  return (
    <View style={styles.root}>
      <ScreenBackground />
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader
          title="Дневник"
          right={
            <Pressable
              onPress={() => navigation.navigate('Settings')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Настройки"
            >
              <Feather name="settings" size={22} color={theme.text.primary} />
            </Pressable>
          }
        />
        <ScreenPageTabs>
          <SegmentedControl options={TAB_OPTIONS} value={activeTab} onChange={setActiveTab} />
        </ScreenPageTabs>
        {databaseProfile === 'sandbox' ? (
          <View style={styles.bannerWrap}>
            <SandboxModeBanner />
          </View>
        ) : null}

        {activeTab === 'personal' ? (
          personalBody()
        ) : (
          <ScreenScrollFadeChrome>
            <DiaryLettersPanel
              entries={letterList.entries}
              isLoading={letterList.isLoading}
              loadFailed={letterList.loadFailed}
              sealedCount={sealedCount}
              afterDemobilization={Boolean(afterDemobilization)}
              resolveTitle={resolveTitle}
              onOpen={openLetter}
              onCreate={() => navigation.navigate('LetterTheme', {})}
              onRetry={() => void letterList.reload()}
              bindList={bindFlatList}
              footer={letterBookFooter}
            />
          </ScreenScrollFadeChrome>
        )}
      </SafeAreaView>

      <LetterBookExportModal visible={bookVisible} onClose={() => setBookVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingBottom: 96,
  },
  bannerWrap: {
    paddingHorizontal: layout.screenPadding,
  },
  calendarToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  calendarToggleText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: layout.screenPadding,
  },
  errorText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    textAlign: 'center',
  },
  retryText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 4,
    borderWidth: 1,
    marginTop: 8,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 17,
  },
  cardHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    marginTop: 4,
  },
});
