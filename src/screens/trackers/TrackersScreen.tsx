import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { format } from 'date-fns';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import { UndoSnackbar } from '@/components/events/UndoSnackbar';
import { SandboxModeBanner } from '@/components/common/SandboxModeBanner';
import { CallDayPanel } from '@/components/trackers/CallDayPanel';
import { CallEntryDetailModal } from '@/components/trackers/CallEntryDetailModal';
import { MeetingDayPanel } from '@/components/trackers/MeetingDayPanel';
import { MeetingEntryDetailModal } from '@/components/trackers/MeetingEntryDetailModal';
import { SegmentedControl } from '@/components/common/SegmentedControl';
import { TrackerCalendar } from '@/components/common/TrackerCalendar';
import { TrackerStatGrid } from '@/components/trackers/TrackerStatGrid';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ScreenPageTabs } from '@/components/common/ScreenPageTabs';
import { useScreenBottomFadeScroll } from '@/hooks/useScreenBottomFadeScroll';
import { useCallTracker } from '@/hooks/useCallTracker';
import { useMeetingTracker } from '@/hooks/useMeetingTracker';
import { useTrackerStore } from '@/stores/useTrackerStore';
import { getDiaryLockPresence, type DiaryLockPresence } from '@/services/diaryLock';
import {
  touchDiarySession,
  unlockDiarySession,
  useDiarySessionUnlocked,
} from '@/services/diarySession';
import { getActiveDatabaseProfile, type DatabaseProfileId } from '@/services/database';
import { DiaryLockScreen } from '@/screens/diary/DiaryLockScreen';
import type { CallEntry, MeetingEntry } from '@/types/trackers';
import type { MainTabParamList } from '@/types/navigation';
import {
  getCallStats,
  getEntryCountsByDate,
  getMeetingStats,
  type TrackerStatItem,
} from '@/utils/trackerCalculations';
import { tryParseDateKey } from '@/utils/meetingTime';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

const TAB_OPTIONS = [
  { value: 'calls' as const, label: 'Звонки' },
  { value: 'meetings' as const, label: 'Встречи' },
];

function todayKey(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function TrackersScreen() {
  const { bindScrollView } = useScreenBottomFadeScroll();
  const theme = useAppTheme();
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const activeTab = useTrackerStore((state) => state.activeTab);
  const setActiveTab = useTrackerStore((state) => state.setActiveTab);
  const [seenTabs, setSeenTabs] = useState(() => ({
    calls: activeTab === 'calls',
    meetings: activeTab === 'meetings',
  }));
  const [lockPresence, setLockPresence] = useState<DiaryLockPresence | null>(null);
  const [databaseProfile, setDatabaseProfile] = useState<DatabaseProfileId>('main');
  const [statsNow, setStatsNow] = useState(() => new Date());
  const sessionUnlocked = useDiarySessionUnlocked();
  const unlocked = lockPresence === 'disabled' || (lockPresence === 'enabled' && sessionUnlocked);
  const profileReadyRef = useRef(false);

  useEffect(() => {
    setSeenTabs((current) => (current[activeTab] ? current : { ...current, [activeTab]: true }));
  }, [activeTab]);

  const {
    isLoading: callsLoading,
    loadFailed: callsLoadFailed,
    entries: callEntries,
    pendingDeletion: pendingCallDeletion,
    reload: reloadCalls,
    addEntry: addCallEntry,
    updateEntry: updateCallEntry,
    deleteEntry: deleteCallEntry,
    undoDelete: undoCallDelete,
  } = useCallTracker({ enabled: unlocked && seenTabs.calls });

  const {
    isLoading: meetingsLoading,
    loadFailed: meetingsLoadFailed,
    entries: meetingEntries,
    pendingDeletion: pendingMeetingDeletion,
    reload: reloadMeetings,
    addEntry: addMeetingEntry,
    updateEntry: updateMeetingEntry,
    deleteEntry: deleteMeetingEntry,
    undoDelete: undoMeetingDelete,
  } = useMeetingTracker({ enabled: unlocked && seenTabs.meetings });

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [searchQuery, setSearchQuery] = useState('');
  const [lastUndoKind, setLastUndoKind] = useState<'calls' | 'meetings' | null>(null);
  const [selectedCallEntry, setSelectedCallEntry] = useState<CallEntry | null>(null);
  const [selectedMeetingEntry, setSelectedMeetingEntry] = useState<MeetingEntry | null>(null);
  const [editingCall, setEditingCall] = useState<CallEntry | null>(null);
  const [editingMeeting, setEditingMeeting] = useState<MeetingEntry | null>(null);

  useEffect(() => {
    if (!tryParseDateKey(selectedDate)) {
      setSelectedDate(todayKey());
    }
  }, [selectedDate]);

  useFocusEffect(
    useCallback(() => {
      void getDiaryLockPresence().then(setLockPresence);
      void getActiveDatabaseProfile().then(setDatabaseProfile);
      setStatsNow(new Date());
      const timer = setInterval(() => setStatsNow(new Date()), 60000);
      if (!unlocked) {
        return () => clearInterval(timer);
      }
      if (activeTab === 'calls' && callsLoadFailed) {
        void reloadCalls();
      }
      if (activeTab === 'meetings' && meetingsLoadFailed) {
        void reloadMeetings();
      }
      return () => clearInterval(timer);
    }, [activeTab, callsLoadFailed, meetingsLoadFailed, reloadCalls, reloadMeetings, unlocked]),
  );

  useEffect(() => {
    if (!unlocked) {
      return;
    }
    if (!profileReadyRef.current) {
      profileReadyRef.current = true;
      return;
    }
    void reloadCalls();
    if (seenTabs.meetings) {
      void reloadMeetings();
    }
  }, [databaseProfile, reloadCalls, reloadMeetings, seenTabs.meetings, unlocked]);

  const handleTabChange = (tab: typeof activeTab) => {
    setActiveTab(tab);
    if (tab === 'calls' && selectedDate > todayKey()) {
      setSelectedDate(todayKey());
    }
    setSelectedCallEntry(null);
    setSelectedMeetingEntry(null);
    setEditingCall(null);
    setEditingMeeting(null);
    setSearchQuery('');
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleCallEntries = useMemo(() => {
    if (!normalizedQuery) {
      return callEntries;
    }
    return callEntries.filter((entry) =>
      `${entry.title ?? ''} ${entry.impressions ?? ''}`.toLowerCase().includes(normalizedQuery),
    );
  }, [callEntries, normalizedQuery]);
  const visibleMeetingEntries = useMemo(() => {
    if (!normalizedQuery) {
      return meetingEntries;
    }
    return meetingEntries.filter((entry) =>
      `${entry.title ?? ''} ${entry.impressions ?? ''}`.toLowerCase().includes(normalizedQuery),
    );
  }, [meetingEntries, normalizedQuery]);

  const callStats = useMemo(() => getCallStats(callEntries), [callEntries]);
  const meetingStats = useMemo(() => getMeetingStats(meetingEntries, statsNow), [meetingEntries, statsNow]);
  const callEntryCounts = useMemo(() => getEntryCountsByDate(visibleCallEntries), [visibleCallEntries]);
  const meetingEntryCounts = useMemo(
    () => getEntryCountsByDate(visibleMeetingEntries),
    [visibleMeetingEntries],
  );

  const handleStatPress = (stat: TrackerStatItem) => {
    if (!stat.date || !stat.entryId) {
      return;
    }
    setSelectedDate(stat.date);
    setSearchQuery('');
    if (activeTab === 'calls') {
      const entry = callEntries.find((item) => item.id === stat.entryId) ?? null;
      setSelectedCallEntry(entry);
      return;
    }
    const entry = meetingEntries.find((item) => item.id === stat.entryId) ?? null;
    setSelectedMeetingEntry(entry);
  };

  const handleDeleteCall = async (id: string) => {
    await deleteCallEntry(id);
    setLastUndoKind('calls');
  };

  const handleDeleteMeeting = async (id: string) => {
    await deleteMeetingEntry(id);
    setLastUndoKind('meetings');
  };

  const activeUndo =
    lastUndoKind === 'meetings' && pendingMeetingDeletion
      ? 'meetings'
      : lastUndoKind === 'calls' && pendingCallDeletion
        ? 'calls'
        : pendingMeetingDeletion
          ? 'meetings'
          : pendingCallDeletion
            ? 'calls'
            : null;

  const isLoading = activeTab === 'calls' ? callsLoading : meetingsLoading;
  const loadFailed = activeTab === 'calls' ? callsLoadFailed : meetingsLoadFailed;

  const handleDayPress = (date: Date) => {
    setSelectedDate(format(date, 'yyyy-MM-dd'));
    setSelectedCallEntry(null);
    setSelectedMeetingEntry(null);
  };

  const handleAddCall = async (
    date: string,
    input: Parameters<typeof addCallEntry>[1],
  ) => {
    const success = await addCallEntry(date, input);
    if (success) {
      setSelectedDate(date);
    }
    return success;
  };

  const handleUpdateCall = async (
    id: string,
    date: string,
    input: Parameters<typeof updateCallEntry>[2],
  ) => {
    const success = await updateCallEntry(id, date, input);
    if (success) {
      setSelectedDate(date);
    }
    return success;
  };

  const handleAddMeeting = async (
    date: string,
    input: Parameters<typeof addMeetingEntry>[1],
  ) => {
    const success = await addMeetingEntry(date, input);
    if (success) {
      setSelectedDate(date);
    }
    return success;
  };

  const handleUpdateMeeting = async (
    id: string,
    date: string,
    input: Parameters<typeof updateMeetingEntry>[2],
  ) => {
    const success = await updateMeetingEntry(id, date, input);
    if (success) {
      setSelectedDate(date);
    }
    return success;
  };

  if (!lockPresence) {
    return (
      <View style={styles.root}>
        <SafeAreaView style={styles.container} edges={['top']}>
          <ScreenHeader title="Трекеры" />
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={theme.text.primary} />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (lockPresence === 'unknown') {
    return (
      <View style={styles.root}>
        <SafeAreaView style={styles.container} edges={['top']}>
          <ScreenHeader title="Трекеры" />
          <View style={styles.loader}>
            <Text style={[styles.errorText, { color: theme.text.primary }]}>Не удалось проверить защиту</Text>
            <Pressable onPress={() => void getDiaryLockPresence().then(setLockPresence)}>
              <Text style={[styles.retryText, { color: theme.text.accent }]}>Повторить</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (lockPresence === 'enabled' && !sessionUnlocked) {
    return (
      <DiaryLockScreen
        onUnlock={() => unlockDiarySession()}
        onCancel={() => navigation.navigate('Home')}
      />
    );
  }

  return (
    <View
      style={styles.root}
      onStartShouldSetResponderCapture={() => {
        touchDiarySession();
        return false;
      }}
    >
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader title="Трекеры" />
        <ScreenPageTabs>
          <SegmentedControl options={TAB_OPTIONS} value={activeTab} onChange={handleTabChange} />
        </ScreenPageTabs>
        {databaseProfile === 'sandbox' ? (
          <View style={styles.bannerWrap}>
            <SandboxModeBanner />
          </View>
        ) : null}

        {isLoading ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={theme.text.primary} />
          </View>
        ) : loadFailed ? (
          <View style={styles.loader}>
            <Text style={[styles.errorText, { color: theme.text.primary }]}>Не удалось открыть трекер</Text>
            <Pressable
              onPress={() => void (activeTab === 'calls' ? reloadCalls() : reloadMeetings())}
            >
              <Text style={[styles.retryText, { color: theme.text.accent }]}>Повторить</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView
            {...bindScrollView({
              style: styles.scroll,
              contentContainerStyle: styles.scrollContent,
              showsVerticalScrollIndicator: false,
              keyboardShouldPersistTaps: 'handled',
            })}
          >
            <TrackerStatGrid
              stats={activeTab === 'calls' ? callStats : meetingStats}
              onStatPress={handleStatPress}
            />

            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={activeTab === 'calls' ? 'Поиск по звонкам' : 'Поиск по встречам'}
              placeholderTextColor={theme.input.placeholder}
              style={[
                styles.searchInput,
                {
                  color: theme.text.primary,
                  borderColor: theme.input.border,
                  backgroundColor: theme.overlay.fill,
                },
              ]}
            />

            <TrackerCalendar
              entryCounts={activeTab === 'calls' ? callEntryCounts : meetingEntryCounts}
              selectedDate={selectedDate}
              onDayPress={handleDayPress}
              onTodayPress={(date) => setSelectedDate(format(date, 'yyyy-MM-dd'))}
              allowFutureDays={activeTab === 'meetings'}
            />

            {activeTab === 'calls' ? (
              <CallDayPanel
                date={selectedDate}
                entries={visibleCallEntries}
                editingEntry={editingCall}
                onAdd={handleAddCall}
                onUpdate={handleUpdateCall}
                onEntryPress={setSelectedCallEntry}
                onEditHandled={() => setEditingCall(null)}
              />
            ) : (
              <MeetingDayPanel
                date={selectedDate}
                entries={visibleMeetingEntries}
                editingEntry={editingMeeting}
                onAdd={handleAddMeeting}
                onUpdate={handleUpdateMeeting}
                onEntryPress={setSelectedMeetingEntry}
                onEditHandled={() => setEditingMeeting(null)}
              />
            )}
          </ScrollView>
        )}
      </SafeAreaView>

      <UndoSnackbar
        visible={activeUndo !== null}
        message={activeUndo === 'meetings' ? 'Встреча удалена' : 'Звонок удалён'}
        onUndo={() => void (activeUndo === 'meetings' ? undoMeetingDelete() : undoCallDelete())}
      />

      <CallEntryDetailModal
        visible={selectedCallEntry !== null}
        entry={selectedCallEntry}
        onClose={() => setSelectedCallEntry(null)}
        onEdit={(entry) => {
          setSelectedDate(entry.date);
          setEditingCall(entry);
        }}
        onDelete={handleDeleteCall}
      />

      <MeetingEntryDetailModal
        visible={selectedMeetingEntry !== null}
        entry={selectedMeetingEntry}
        onClose={() => setSelectedMeetingEntry(null)}
        onEdit={(entry) => {
          setSelectedDate(entry.date);
          setEditingMeeting(entry);
        }}
        onDelete={handleDeleteMeeting}
      />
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
  searchInput: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: layout.screenPadding,
    gap: 16,
    paddingBottom: 24,
  },
});
