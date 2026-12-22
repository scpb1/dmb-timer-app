import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';

import { AudioPlayer } from '@/components/trackers/AudioPlayer';
import { MoodTags } from '@/components/trackers/MoodTags';
import { trackerSheetStyles as styles } from '@/components/trackers/trackerSheetStyles';
import type { CallEntry } from '@/types/trackers';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { formatCallDuration } from '@/utils/durationFormat';
import { tryParseDateKey } from '@/utils/meetingTime';
import { useAppTheme } from '@/theme';

interface CallEntryDetailModalProps {
  visible: boolean;
  entry: CallEntry | null;
  onClose: () => void;
  onEdit: (entry: CallEntry) => void;
  onDelete: (id: string) => Promise<void>;
}

export function CallEntryDetailModal({
  visible,
  entry,
  onClose,
  onEdit,
  onDelete,
}: CallEntryDetailModalProps) {
  const theme = useAppTheme();

  if (!entry) {
    return null;
  }

  const parsedDate = tryParseDateKey(entry.date);
  const dateLabel = parsedDate ? format(parsedDate, 'd MMMM yyyy', { locale: ru }) : null;

  const handleDelete = () => {
    Alert.alert('Удалить звонок?', 'Запись можно вернуть сразу после удаления', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          await onDelete(entry.id);
          onClose();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View style={[styles.sheet, { maxHeight: '85%', backgroundColor: theme.background.start }]}>
          <View style={[styles.handle, { backgroundColor: theme.overlay.border }]} />

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <Text style={[styles.title, { flex: 1, marginRight: 12, color: theme.text.primary }]} numberOfLines={2}>
                {entry.title?.trim() || 'Звонок'}
              </Text>
              <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Закрыть">
                <Feather name="x" size={22} color={theme.text.primary} />
              </Pressable>
            </View>

            <Text style={[styles.duration, { color: theme.text.secondary }]}>
              {dateLabel ? `${dateLabel} · ${formatCallDuration(entry.durationSeconds)}` : formatCallDuration(entry.durationSeconds)}
            </Text>

            {entry.moods && entry.moods.length > 0 ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Настроение</Text>
                <MoodTags moods={entry.moods} />
              </View>
            ) : null}

            {entry.audioUri ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Аудиозапись</Text>
                <AudioPlayer uri={entry.audioUri} fileName={entry.audioName} />
              </View>
            ) : null}

            {entry.impressions ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Впечатления о звонке</Text>
                <Text style={[styles.impressions, { color: theme.text.primary }]}>{entry.impressions}</Text>
              </View>
            ) : null}

            <Pressable
              style={[styles.editButton, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}
              onPress={() => {
                onEdit(entry);
                onClose();
              }}
            >
              <Feather name="edit-2" size={18} color={theme.text.primary} />
              <Text style={[styles.editButtonText, { color: theme.text.primary }]}>Изменить звонок</Text>
            </Pressable>

            <Pressable style={styles.deleteButton} onPress={handleDelete}>
              <Feather name="trash-2" size={18} color={theme.text.accent} />
              <Text style={[styles.deleteButtonText, { color: theme.text.accent }]}>Удалить звонок</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
