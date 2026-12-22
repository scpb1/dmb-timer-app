import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { addYears, format } from 'date-fns';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';

import { DatePicker } from '@/components/common/DatePicker';
import { MeetingTimeRangeInput } from '@/components/trackers/MeetingTimeRangeInput';
import { MoodPicker } from '@/components/trackers/MoodPicker';
import { PhotoGrid } from '@/components/trackers/PhotoGrid';
import { PhotoViewerModal } from '@/components/trackers/PhotoViewerModal';
import { trackerSheetStyles as styles } from '@/components/trackers/trackerSheetStyles';
import type { MeetingEntryInput } from '@/hooks/useMeetingTracker';
import {
  MEETING_PHOTO_LIMIT,
  MEETING_VIDEO_LIMIT,
  TRACKER_IMPRESSIONS_MAX_LENGTH,
  TRACKER_TITLE_MAX_LENGTH,
  type MeetingEntry,
  type MeetingMediaItem,
  type TrackerMood,
} from '@/types/trackers';
import { getMeetingPhotos, getMeetingVideos } from '@/types/trackers';
import { getMeetingDurationSeconds, tryParseDateKey, validateMeetingTimes } from '@/utils/meetingTime';
import { pickImageAssets } from '@/utils/pickImageAssets';
import { useAppTheme } from '@/theme';

interface MeetingEntryFormModalProps {
  visible: boolean;
  date: string;
  entry?: MeetingEntry | null;
  onClose: () => void;
  onSave: (date: string, input: MeetingEntryInput) => Promise<boolean>;
}

export function MeetingEntryFormModal({
  visible,
  date,
  entry,
  onClose,
  onSave,
}: MeetingEntryFormModalProps) {
  const theme = useAppTheme();
  const [entryDate, setEntryDate] = useState(date);
  const [startTime, setStartTime] = useState<string | undefined>();
  const [endTime, setEndTime] = useState<string | undefined>();
  const [title, setTitle] = useState('');
  const [moods, setMoods] = useState<TrackerMood[]>([]);
  const [impressions, setImpressions] = useState('');
  const [photos, setPhotos] = useState<MeetingMediaItem[]>([]);
  const [videos, setVideos] = useState<MeetingMediaItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [viewerItems, setViewerItems] = useState<MeetingMediaItem[]>([]);
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  useEffect(() => {
    if (!visible) {
      return;
    }

    if (entry) {
      setEntryDate(entry.date);
      setStartTime(entry.startTime);
      setEndTime(entry.endTime);
      setTitle(entry.title ?? '');
      setMoods(entry.moods ?? []);
      setImpressions(entry.impressions ?? '');
      setPhotos(getMeetingPhotos(entry).map((uri) => ({ uri, type: 'photo' as const })));
      setVideos(getMeetingVideos(entry));
      setIsSaving(false);
      setViewerVisible(false);
      return;
    }

    setEntryDate(date);
    setStartTime(undefined);
    setEndTime(undefined);
    setTitle('');
    setMoods([]);
    setImpressions('');
    setPhotos([]);
    setVideos([]);
    setIsSaving(false);
    setViewerVisible(false);
  }, [visible, entry, date]);

  const isDirty = entry
    ? entryDate !== entry.date ||
      startTime !== entry.startTime ||
      endTime !== entry.endTime ||
      title !== (entry.title ?? '') ||
      impressions !== (entry.impressions ?? '') ||
      photos.map((item) => item.uri).join() !== getMeetingPhotos(entry).join() ||
      videos.map((item) => item.uri).join() !== getMeetingVideos(entry).map((item) => item.uri).join() ||
      moods.join() !== (entry.moods ?? []).join()
    : Boolean(title || impressions || photos.length || videos.length || moods.length || startTime || endTime);

  const requestClose = () => {
    if (isSaving) {
      return;
    }
    if (!isDirty) {
      onClose();
      return;
    }
    Alert.alert('Закрыть без сохранения?', 'Введённые данные пропадут', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Закрыть', style: 'destructive', onPress: onClose },
    ]);
  };

  const pickPhotosFromLibrary = async () => {
    const remaining = MEETING_PHOTO_LIMIT - photos.length;
    if (remaining <= 0) {
      Alert.alert('Лимит фото', `Можно прикрепить не больше ${MEETING_PHOTO_LIMIT} фото`);
      return;
    }
    const assets = await pickImageAssets({
      source: 'library',
      deniedMessage: 'Разрешите доступ к галерее',
      picker: {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.8,
        selectionLimit: remaining,
      },
    });
    if (!assets) {
      return;
    }
    setPhotos((current) => [
      ...current,
      ...assets.slice(0, remaining).map((asset) => ({ uri: asset.uri, type: 'photo' as const })),
    ]);
  };

  const pickPhotoFromCamera = async () => {
    if (photos.length >= MEETING_PHOTO_LIMIT) {
      Alert.alert('Лимит фото', `Можно прикрепить не больше ${MEETING_PHOTO_LIMIT} фото`);
      return;
    }
    const assets = await pickImageAssets({
      source: 'camera',
      deniedMessage: 'Разрешите доступ к камере',
      picker: {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
      },
    });
    const asset = assets?.[0];
    if (!asset) {
      return;
    }
    setPhotos((current) => [...current, { uri: asset.uri, type: 'photo' }]);
  };

  const pickVideosFromLibrary = async () => {
    const remaining = MEETING_VIDEO_LIMIT - videos.length;
    if (remaining <= 0) {
      Alert.alert('Лимит видео', `Можно прикрепить не больше ${MEETING_VIDEO_LIMIT} видео`);
      return;
    }
    const assets = await pickImageAssets({
      source: 'library',
      deniedMessage: 'Разрешите доступ к галерее',
      picker: {
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        allowsMultipleSelection: true,
        quality: 0.8,
        selectionLimit: remaining,
        videoMaxDuration: 600,
      },
    });
    if (!assets) {
      return;
    }
    setVideos((current) => [
      ...current,
      ...assets.slice(0, remaining).map((asset) => ({ uri: asset.uri, type: 'video' as const })),
    ]);
  };

  const pickVideoFromCamera = async () => {
    if (videos.length >= MEETING_VIDEO_LIMIT) {
      Alert.alert('Лимит видео', `Можно прикрепить не больше ${MEETING_VIDEO_LIMIT} видео`);
      return;
    }
    const assets = await pickImageAssets({
      source: 'camera',
      deniedMessage: 'Разрешите доступ к камере',
      picker: {
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        quality: 0.8,
        videoMaxDuration: 600,
      },
    });
    const asset = assets?.[0];
    if (!asset) {
      return;
    }
    setVideos((current) => [...current, { uri: asset.uri, type: 'video' }]);
  };

  const openViewer = (items: MeetingMediaItem[], index: number) => {
    setViewerItems(items);
    setViewerIndex(index);
    setViewerVisible(true);
  };

  const handleSave = async () => {
    const timeError = validateMeetingTimes(entryDate, startTime, endTime);
    if (timeError) {
      Alert.alert('Укажите время', timeError);
      return;
    }

    const mediaItems: MeetingMediaItem[] = [...photos, ...videos];
    const durationSeconds =
      getMeetingDurationSeconds({
        startTime,
        endTime,
        durationSeconds: 0,
      }) ?? 0;

    setIsSaving(true);
    const success = await onSave(entryDate, {
      title,
      startTime,
      endTime,
      durationSeconds,
      moods: moods.length > 0 ? moods : undefined,
      mediaItems: mediaItems.length > 0 ? mediaItems : undefined,
      impressions,
    });
    setIsSaving(false);

    if (success) {
      onClose();
    } else {
      Alert.alert('Ошибка', 'Не удалось сохранить встречу');
    }
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={requestClose}>
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable style={styles.backdrop} onPress={requestClose} />

          <View style={[styles.sheet, { maxHeight: '92%', backgroundColor: theme.background.start }]}>
            <View style={[styles.handle, { backgroundColor: theme.overlay.border }]} />

            <ScrollView
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.header}>
                <View>
                  <Text style={[styles.title, { color: theme.text.primary }]}>
                    {entry ? 'Изменить встречу' : 'Новая встреча'}
                  </Text>
                </View>
                <Pressable onPress={requestClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Закрыть">
                  <Feather name="x" size={22} color={theme.text.primary} />
                </Pressable>
              </View>

              <DatePicker
                label="Дата"
                value={tryParseDateKey(entryDate)}
                onChange={(next) => {
                  const nextDate = format(next, 'yyyy-MM-dd');
                  setEntryDate(nextDate);
                  if (!startTime) {
                    setEndTime(undefined);
                  }
                }}
                maximumDate={addYears(new Date(), 2)}
                labelStyle={[styles.datePickerLabel, { color: theme.text.secondary }]}
                buttonStyle={[styles.datePickerButton, { backgroundColor: theme.overlay.fill }]}
                buttonTextStyle={styles.datePickerButtonText}
              />

              <MeetingTimeRangeInput
                date={entryDate}
                startTime={startTime}
                endTime={endTime}
                onChangeStart={setStartTime}
                onChangeEnd={setEndTime}
              />

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>Название</Text>
                <TextInput
                  style={[
                    styles.titleInput,
                    {
                      borderColor: theme.input.border,
                      color: theme.text.primary,
                      backgroundColor: theme.overlay.fill,
                    },
                  ]}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Как назвать встречу?"
                  placeholderTextColor={theme.input.placeholder}
                  maxLength={TRACKER_TITLE_MAX_LENGTH}
                />
              </View>

              <MoodPicker value={moods} onChange={setMoods} />

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>
                  Фото · {photos.length} из {MEETING_PHOTO_LIMIT}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    style={[
                      styles.attachButton,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={pickPhotosFromLibrary}
                  >
                    <Feather name="image" size={18} color={theme.text.primary} />
                    <Text style={[styles.attachButtonText, { color: theme.text.primary }]}>Галерея</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.attachButton,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={pickPhotoFromCamera}
                  >
                    <Feather name="camera" size={18} color={theme.text.primary} />
                    <Text style={[styles.attachButtonText, { color: theme.text.primary }]}>Камера</Text>
                  </Pressable>
                </View>
                <PhotoGrid
                  items={photos}
                  editable
                  onItemPress={(index) => openViewer(photos, index)}
                  onRemove={(index) => setPhotos((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>
                  Видео · {videos.length} из {MEETING_VIDEO_LIMIT}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    style={[
                      styles.attachButton,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={pickVideosFromLibrary}
                  >
                    <Feather name="video" size={18} color={theme.text.primary} />
                    <Text style={[styles.attachButtonText, { color: theme.text.primary }]}>Галерея</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.attachButton,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={pickVideoFromCamera}
                  >
                    <Feather name="camera" size={18} color={theme.text.primary} />
                    <Text style={[styles.attachButtonText, { color: theme.text.primary }]}>Камера</Text>
                  </Pressable>
                </View>
                <PhotoGrid
                  items={videos}
                  editable
                  onItemPress={(index) => openViewer(videos, index)}
                  onRemove={(index) => setVideos((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>Впечатления о встрече</Text>
                <TextInput
                  style={[
                    styles.textArea,
                    {
                      borderColor: theme.input.border,
                      color: theme.text.primary,
                      backgroundColor: theme.overlay.fill,
                    },
                  ]}
                  value={impressions}
                  onChangeText={setImpressions}
                  placeholder="Как прошла встреча?"
                  placeholderTextColor={theme.input.placeholder}
                  multiline
                  maxLength={TRACKER_IMPRESSIONS_MAX_LENGTH}
                />
              </View>

              <Pressable
                style={[
                  styles.saveButton,
                  { backgroundColor: theme.text.primary },
                  isSaving && styles.saveButtonDisabled,
                ]}
                onPress={handleSave}
                disabled={isSaving}
              >
                <Text style={[styles.saveButtonText, { color: theme.background.start }]}>
                  {isSaving ? 'Сохранение…' : 'Сохранить'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
