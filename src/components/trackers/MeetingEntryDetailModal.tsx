import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';

import { MoodTags } from '@/components/trackers/MoodTags';
import { PhotoGrid } from '@/components/trackers/PhotoGrid';
import { PhotoViewerModal } from '@/components/trackers/PhotoViewerModal';
import { trackerSheetStyles as styles } from '@/components/trackers/trackerSheetStyles';
import type { MeetingEntry, MeetingMediaItem } from '@/types/trackers';
import { getMeetingPhotos, getMeetingVideos } from '@/types/trackers';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { formatMeetingListMeta, tryParseDateKey } from '@/utils/meetingTime';
import { useAppTheme } from '@/theme';

interface MeetingEntryDetailModalProps {
  visible: boolean;
  entry: MeetingEntry | null;
  onClose: () => void;
  onEdit: (entry: MeetingEntry) => void;
  onDelete: (id: string) => Promise<void>;
}

export function MeetingEntryDetailModal({
  visible,
  entry,
  onClose,
  onEdit,
  onDelete,
}: MeetingEntryDetailModalProps) {
  const theme = useAppTheme();
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerItems, setViewerItems] = useState<MeetingMediaItem[]>([]);

  if (!entry) {
    return null;
  }

  const photos = getMeetingPhotos(entry).map((uri) => ({ uri, type: 'photo' as const }));
  const videos = getMeetingVideos(entry);
  const timeLabel = formatMeetingListMeta(entry);
  const parsedDate = tryParseDateKey(entry.date);
  const dateLabel = parsedDate ? format(parsedDate, 'd MMMM yyyy', { locale: ru }) : null;

  const handleDelete = () => {
    Alert.alert('Удалить встречу?', 'Запись можно вернуть сразу после удаления', [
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
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <View style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={onClose} />

          <View style={[styles.sheet, { maxHeight: '85%', backgroundColor: theme.background.start }]}>
            <View style={[styles.handle, { backgroundColor: theme.overlay.border }]} />

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              <View style={styles.header}>
                <Text style={[styles.title, { flex: 1, marginRight: 12, color: theme.text.primary }]} numberOfLines={2}>
                  {entry.title?.trim() || 'Встреча'}
                </Text>
                <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Закрыть">
                  <Feather name="x" size={22} color={theme.text.primary} />
                </Pressable>
              </View>

              <Text style={[styles.duration, { color: theme.text.secondary }]}>
                {dateLabel ? `${dateLabel}${timeLabel ? ` · ${timeLabel}` : ''}` : timeLabel ?? ''}
              </Text>

              {entry.moods && entry.moods.length > 0 ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Настроение</Text>
                  <MoodTags moods={entry.moods} />
                </View>
              ) : null}

              {photos.length > 0 ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Фото</Text>
                  <PhotoGrid
                    items={photos}
                    onItemPress={(index) => {
                      setViewerItems(photos);
                      setViewerIndex(index);
                      setViewerVisible(true);
                    }}
                  />
                </View>
              ) : null}

              {videos.length > 0 ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Видео</Text>
                  <PhotoGrid
                    items={videos}
                    onItemPress={(index) => {
                      setViewerItems(videos);
                      setViewerIndex(index);
                      setViewerVisible(true);
                    }}
                  />
                </View>
              ) : null}

              {entry.impressions ? (
                <View style={styles.section}>
                  <Text style={[styles.sectionLabel, { color: theme.text.secondary }]}>Впечатления о встрече</Text>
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
                <Text style={[styles.editButtonText, { color: theme.text.primary }]}>Изменить встречу</Text>
              </Pressable>

              <Pressable style={styles.deleteButton} onPress={handleDelete}>
                <Feather name="trash-2" size={18} color={theme.text.accent} />
                <Text style={[styles.deleteButtonText, { color: theme.text.accent }]}>Удалить встречу</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <PhotoViewerModal
        visible={viewerVisible}
        items={viewerItems}
        initialIndex={viewerIndex}
        onClose={() => setViewerVisible(false)}
      />
    </>
  );
}
