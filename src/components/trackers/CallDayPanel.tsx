import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';

import { CallEntryFormModal } from '@/components/trackers/CallEntryFormModal';
import { MoodTags } from '@/components/trackers/MoodTags';
import type { CallEntryInput } from '@/hooks/useCallTracker';
import type { CallEntry } from '@/types/trackers';
import { formatCallDuration } from '@/utils/durationFormat';
import { tryParseDateKey } from '@/utils/meetingTime';
import { getEntriesForDate } from '@/utils/trackerCalculations';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface CallDayPanelProps {
  date: string;
  entries: CallEntry[];
  editingEntry?: CallEntry | null;
  onAdd: (date: string, input: CallEntryInput) => Promise<boolean>;
  onUpdate: (id: string, date: string, input: CallEntryInput) => Promise<boolean>;
  onEntryPress: (entry: CallEntry) => void;
  onEditHandled?: () => void;
}

export function CallDayPanel({
  date,
  entries,
  editingEntry,
  onAdd,
  onUpdate,
  onEntryPress,
  onEditHandled,
}: CallDayPanelProps) {
  const theme = useAppTheme();
  const [formVisible, setFormVisible] = useState(false);

  const dayEntries = useMemo(() => getEntriesForDate(entries, date), [entries, date]);
  const parsedDate = tryParseDateKey(date);
  const formattedDate = parsedDate ? format(parsedDate, 'd MMMM yyyy', { locale: ru }) : date;

  useEffect(() => {
    if (editingEntry) {
      setFormVisible(true);
    }
  }, [editingEntry]);

  const openCreate = () => {
    onEditHandled?.();
    setFormVisible(true);
  };

  const handleCloseForm = () => {
    setFormVisible(false);
    onEditHandled?.();
  };

  const handleSave = async (entryDate: string, input: CallEntryInput) => {
    if (editingEntry) {
      return onUpdate(editingEntry.id, entryDate, input);
    }
    return onAdd(entryDate, input);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.dateTitle, { color: theme.text.primary }]}>{formattedDate}</Text>
      <Text style={[styles.sectionTitle, { color: theme.text.secondary }]}>Звонки за день</Text>

      {dayEntries.length === 0 ? (
        <Text style={[styles.emptyText, { color: theme.text.secondary }]}>Нет записей за этот день</Text>
      ) : (
        <View style={styles.list}>
          {dayEntries.map((entry, index) => (
            <Pressable
              key={entry.id}
              style={[styles.card, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
              onPress={() => onEntryPress(entry)}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: theme.text.primary }]} numberOfLines={2}>
                  {entry.title?.trim() || `Звонок ${index + 1}`}
                </Text>
                <Text style={[styles.cardDuration, { color: theme.text.secondary }]}>
                  {formatCallDuration(entry.durationSeconds)}
                </Text>
              </View>
              <MoodTags moods={entry.moods} compact />
              {entry.impressions ? (
                <Text style={[styles.cardPreview, { color: theme.text.primary }]} numberOfLines={2}>
                  {entry.impressions}
                </Text>
              ) : null}
              {entry.audioUri ? (
                <View style={styles.metaItem}>
                  <Feather name="music" size={14} color={theme.text.secondary} />
                  <Text style={[styles.metaText, { color: theme.text.secondary }]}>Аудио</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      )}

      <Pressable
        style={[styles.addButton, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
        onPress={openCreate}
      >
        <Feather name="plus" size={18} color={theme.text.primary} />
        <Text style={[styles.addButtonText, { color: theme.text.primary }]}>Добавить звонок</Text>
      </Pressable>

      <CallEntryFormModal
        visible={formVisible}
        date={date}
        entry={formVisible ? editingEntry : null}
        onClose={handleCloseForm}
        onSave={handleSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  dateTitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 20,
    textTransform: 'capitalize',
  },
  sectionTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  emptyText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  list: {
    gap: 10,
  },
  card: {
    borderRadius: 4,
    padding: 14,
    borderWidth: 1,
    gap: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardTitle: {
    flex: 1,
    marginRight: 8,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  cardDuration: {
    flexShrink: 0,
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  cardPreview: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    lineHeight: 18,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 4,
    borderWidth: 1,
  },
  addButtonText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
});
