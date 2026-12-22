import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Audio } from 'expo-av';
import { Feather } from '@expo/vector-icons';

import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { logger } from '@/utils/logger';

interface CallAudioRecorderProps {
  onRecorded: (uri: string, name: string) => void;
}

export function CallAudioRecorder({ onRecorded }: CallAudioRecorderProps) {
  const theme = useAppTheme();
  const recordingRef = useRef<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    return () => {
      const current = recordingRef.current;
      recordingRef.current = null;
      if (current) {
        void current.stopAndUnloadAsync().catch(() => undefined);
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к микрофону');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await recording.startAsync();
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (error) {
      logger.error('Ошибка записи аудио трекера', error);
      Alert.alert('Ошибка', 'Не удалось начать запись');
    }
  };

  const stopRecording = async () => {
    const recording = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);
    if (!recording) {
      return;
    }

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
      if (!uri) {
        Alert.alert('Ошибка', 'Запись не сохранилась');
        return;
      }
      onRecorded(uri, 'Запись звонка');
    } catch (error) {
      logger.error('Ошибка остановки записи трекера', error);
      Alert.alert('Ошибка', 'Не удалось сохранить запись');
    }
  };

  return (
    <View>
      <Pressable
        style={[
          styles.button,
          {
            backgroundColor: theme.overlay.fill,
            borderColor: theme.overlay.border,
          },
        ]}
        onPress={() => void (isRecording ? stopRecording() : startRecording())}
        accessibilityRole="button"
        accessibilityLabel={isRecording ? 'Остановить запись' : 'Записать аудио'}
      >
        <Feather name={isRecording ? 'square' : 'mic'} size={18} color={theme.text.primary} />
        <Text style={[styles.buttonText, { color: theme.text.primary }]}>
          {isRecording ? 'Остановить запись' : 'Записать'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 4,
    borderWidth: 1,
  },
  buttonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
});
