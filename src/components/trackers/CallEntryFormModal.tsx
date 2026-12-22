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
import { format } from 'date-fns';
import { Feather } from '@expo/vector-icons';

import { DatePicker } from '@/components/common/DatePicker';
import { CallAudioRecorder } from '@/components/trackers/CallAudioRecorder';
import { CallDurationInput } from '@/components/trackers/CallDurationInput';
import { MoodPicker } from '@/components/trackers/MoodPicker';
import { trackerSheetStyles as styles } from '@/components/trackers/trackerSheetStyles';
import type { CallEntryInput } from '@/hooks/useCallTracker';
import {
  TRACKER_IMPRESSIONS_MAX_LENGTH,
  TRACKER_TITLE_MAX_LENGTH,
  type CallEntry,
  type TrackerMood,
} from '@/types/trackers';
import { tryParseDateKey } from '@/utils/meetingTime';
import { isAudioPickerAvailable, pickAudioFile } from '@/utils/pickAudioFile';
import { useAppTheme } from '@/theme';

interface CallEntryFormModalProps {
  visible: boolean;
  date: string;
  entry?: CallEntry | null;
  onClose: () => void;
  onSave: (date: string, input: CallEntryInput) => Promise<boolean>;
}

function splitDuration(totalSeconds: number): { hours: number; minutes: number; seconds: number } {
  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export function CallEntryFormModal({
  visible,
  date,
  entry,
  onClose,
  onSave,
}: CallEntryFormModalProps) {
  const theme = useAppTheme();
  const [entryDate, setEntryDate] = useState(date);
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [title, setTitle] = useState('');
  const [moods, setMoods] = useState<TrackerMood[]>([]);
  const [impressions, setImpressions] = useState('');
  const [audioUri, setAudioUri] = useState<string | undefined>();
  const [audioName, setAudioName] = useState<string | undefined>();
  const [isSaving, setIsSaving] = useState(false);
  const pickerAvailable = isAudioPickerAvailable();

  useEffect(() => {
    if (!visible) {
      return;
    }

    if (entry) {
      const parts = splitDuration(entry.durationSeconds);
      setEntryDate(entry.date);
      setHours(parts.hours);
      setMinutes(parts.minutes);
      setSeconds(parts.seconds);
      setTitle(entry.title ?? '');
      setMoods(entry.moods ?? []);
      setImpressions(entry.impressions ?? '');
      setAudioUri(entry.audioUri);
      setAudioName(entry.audioName);
      setIsSaving(false);
      return;
    }

    setEntryDate(date);
    setHours(0);
    setMinutes(0);
    setSeconds(0);
    setTitle('');
    setMoods([]);
    setImpressions('');
    setAudioUri(undefined);
    setAudioName(undefined);
    setIsSaving(false);
  }, [visible, entry, date]);

  const isDirty = entry
    ? entryDate !== entry.date ||
      hours * 3600 + minutes * 60 + seconds !== entry.durationSeconds ||
      title !== (entry.title ?? '') ||
      impressions !== (entry.impressions ?? '') ||
      audioUri !== entry.audioUri ||
      moods.join() !== (entry.moods ?? []).join()
    : Boolean(title || impressions || audioUri || moods.length || hours || minutes || seconds);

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

  const attachAudio = async () => {
    const picked = await pickAudioFile();
    if (!picked) {
      return;
    }
    setAudioUri(picked.uri);
    setAudioName(picked.name);
  };

  const handleSave = async () => {
    const durationSeconds = hours * 3600 + minutes * 60 + seconds;
    if (durationSeconds <= 0) {
      Alert.alert('Укажите длительность', 'Длительность звонка должна быть больше 0');
      return;
    }

    setIsSaving(true);
    const success = await onSave(entryDate, {
      title,
      durationSeconds,
      moods: moods.length > 0 ? moods : undefined,
      audioUri,
      audioName,
      impressions,
    });
    setIsSaving(false);

    if (success) {
      onClose();
    } else {
      Alert.alert('Ошибка', 'Не удалось сохранить звонок');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={requestClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={styles.backdrop} onPress={requestClose} />

        <View style={[styles.sheet, { maxHeight: '90%', backgroundColor: theme.background.start }]}>
          <View style={[styles.handle, { backgroundColor: theme.overlay.border }]} />

          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.header}>
              <View>
                <Text style={[styles.title, { color: theme.text.primary }]}>
                  {entry ? 'Изменить звонок' : 'Новый звонок'}
                </Text>
              </View>
              <Pressable onPress={requestClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Закрыть">
                <Feather name="x" size={22} color={theme.text.primary} />
              </Pressable>
            </View>

            <DatePicker
              label="Дата"
              value={tryParseDateKey(entryDate)}
              onChange={(next) => setEntryDate(format(next, 'yyyy-MM-dd'))}
              maximumDate={new Date()}
              labelStyle={[styles.datePickerLabel, { color: theme.text.secondary }]}
              buttonStyle={[styles.datePickerButton, { backgroundColor: theme.overlay.fill }]}
              buttonTextStyle={styles.datePickerButtonText}
            />

            <CallDurationInput
              hours={hours}
              minutes={minutes}
              seconds={seconds}
              onChangeHours={setHours}
              onChangeMinutes={setMinutes}
              onChangeSeconds={setSeconds}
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
                placeholder="Как назвать звонок?"
                placeholderTextColor={theme.input.placeholder}
                maxLength={TRACKER_TITLE_MAX_LENGTH}
              />
            </View>

            <MoodPicker value={moods} onChange={setMoods} />

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>Аудиозапись</Text>
              <View style={{ gap: 10 }}>
                <CallAudioRecorder
                  onRecorded={(uri, name) => {
                    setAudioUri(uri);
                    setAudioName(name);
                  }}
                />
                {pickerAvailable ? (
                  <Pressable
                    style={[
                      styles.attachButton,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={attachAudio}
                  >
                    <Feather name="paperclip" size={18} color={theme.text.primary} />
                    <Text style={[styles.attachButtonText, { color: theme.text.primary, maxWidth: 220 }]}>
                      {audioName ?? 'Прикрепить файл'}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>
                    Можно записать звук с микрофона. Прикрепить готовый файл в этой сборке нельзя.
                  </Text>
                )}
              </View>
              {audioUri ? (
                <Pressable onPress={() => { setAudioUri(undefined); setAudioName(undefined); }}>
                  <Text style={{ color: theme.text.accent, fontSize: 13 }}>Убрать аудио</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>Впечатления о звонке</Text>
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
                placeholder="Как прошёл звонок?"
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
  );
}
