import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';

import { MeetingEntryFormModal } from '@/components/trackers/MeetingEntryFormModal';
import { MoodTags } from '@/components/trackers/MoodTags';
import type { MeetingEntryInput } from '@/hooks/useMeetingTracker';
import type { MeetingEntry } from '@/types/trackers';
import { getMeetingMediaCount } from '@/types/trackers';
import { formatMeetingListMeta, tryParseDateKey } from '@/utils/meetingTime';
import { getEntriesForDate } from '@/utils/trackerCalculations';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface MeetingDayPanelProps {
  date: string;
  entries: MeetingEntry[];
  editingEntry?: MeetingEntry | null;
  onAdd: (date: string, input: MeetingEntryInput) => Promise<boolean>;
  onUpdate: (id: string, date: string, input: MeetingEntryInput) => Promise<boolean>;
  onEntryPress: (entry: MeetingEntry) => void;
  onEditHandled?: () => void;
}

export function MeetingDayPanel({
  date,
  entries,
  editingEntry,
  onAdd,
  onUpdate,
  onEntryPress,
  onEditHandled,
}: MeetingDayPanelProps) {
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

  const handleSave = async (entryDate: string, input: MeetingEntryInput) => {
    if (editingEntry) {
      return onUpdate(editingEntry.id, entryDate, input);
    }
    return onAdd(entryDate, input);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.dateTitle, { color: theme.text.primary }]}>{formattedDate}</Text>
      <Text style={[styles.sectionTitle, { color: theme.text.secondary }]}>Встречи за день</Text>

      {dayEntries.length === 0 ? (
        <Text style={[styles.emptyText, { color: theme.text.secondary }]}>Нет записей за этот день</Text>
      ) : (
        <View style={styles.list}>
          {dayEntries.map((entry, index) => {
            const mediaCount = getMeetingMediaCount(entry);
            const timeLabel = formatMeetingListMeta(entry);

            return (
              <Pressable
                key={entry.id}
                style={[styles.card, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
                onPress={() => onEntryPress(entry)}
              >
                <View style={styles.cardHeader}>
                  <Text style={[styles.cardTitle, { color: theme.text.primary }]} numberOfLines={2}>
                    {entry.title?.trim() || `Встреча ${index + 1}`}
                  </Text>
                  {timeLabel ? (
                    <Text style={[styles.cardDuration, { color: theme.text.secondary }]}>{timeLabel}</Text>
                  ) : null}
                </View>
                <MoodTags moods={entry.moods} compact />
                {entry.impressions ? (
                  <Text style={[styles.cardPreview, { color: theme.text.primary }]} numberOfLines={2}>
                    {entry.impressions}
                  </Text>
                ) : null}
                <View style={styles.cardMeta}>
                  {mediaCount.photos > 0 ? (
                    <View style={styles.metaItem}>
                      <Feather name="image" size={14} color={theme.text.secondary} />
                      <Text style={[styles.metaText, { color: theme.text.secondary }]}>
                        {mediaCount.photos} фото
                      </Text>
                    </View>
                  ) : null}
                  {mediaCount.videos > 0 ? (
                    <View style={styles.metaItem}>
                      <Feather name="video" size={14} color={theme.text.secondary} />
                      <Text style={[styles.metaText, { color: theme.text.secondary }]}>Видео</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <Pressable
        style={[styles.addButton, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
        onPress={openCreate}
      >
        <Feather name="plus" size={18} color={theme.text.primary} />
        <Text style={[styles.addButtonText, { color: theme.text.primary }]}>Добавить встречу</Text>
      </Pressable>

      <MeetingEntryFormModal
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
    maxWidth: '46%',
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  cardPreview: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    lineHeight: 18,
  },
  cardMeta: {
    flexDirection: 'row',
    gap: 12,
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
