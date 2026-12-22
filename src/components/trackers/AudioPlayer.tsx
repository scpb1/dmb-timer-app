import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Audio } from 'expo-av';
import { Feather } from '@expo/vector-icons';

import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { logger } from '@/utils/logger';

interface AudioPlayerProps {
  uri: string;
  fileName?: string;
}

async function ensurePlaybackMode(): Promise<void> {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
    shouldDuckAndroid: true,
    playThroughEarpieceAndroid: false,
  });
}

function formatClock(millis: number): string {
  const totalSeconds = Math.max(0, Math.floor(millis / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function AudioPlayer({ uri, fileName }: AudioPlayerProps) {
  const theme = useAppTheme();
  const soundRef = useRef<Audio.Sound | null>(null);
  const generationRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);

  useEffect(() => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    setIsPlaying(false);
    setFailed(false);
    setPositionMillis(0);
    setDurationMillis(0);
    const previous = soundRef.current;
    soundRef.current = null;
    if (previous) {
      previous.unloadAsync().catch(() => undefined);
    }

    return () => {
      generationRef.current += 1;
      const current = soundRef.current;
      soundRef.current = null;
      current?.unloadAsync().catch(() => undefined);
    };
  }, [uri]);

  const togglePlayback = async () => {
    const generation = generationRef.current;
    try {
      if (isPlaying && soundRef.current) {
        await soundRef.current.pauseAsync();
        setIsPlaying(false);
        return;
      }

      setIsLoading(true);
      await ensurePlaybackMode();

      if (!soundRef.current) {
        const { sound } = await Audio.Sound.createAsync({ uri });
        if (generation !== generationRef.current) {
          await sound.unloadAsync();
          return;
        }
        soundRef.current = sound;
        sound.setOnPlaybackStatusUpdate((status) => {
          if (!status.isLoaded) {
            return;
          }
          setIsPlaying(status.isPlaying);
          setPositionMillis(status.positionMillis);
          setDurationMillis(status.durationMillis ?? 0);
          if (status.didJustFinish) {
            setIsPlaying(false);
            void sound.setPositionAsync(0);
          }
        });
      }

      const status = await soundRef.current.getStatusAsync();
      if (status.isLoaded && status.didJustFinish) {
        await soundRef.current.setPositionAsync(0);
      }
      await soundRef.current.playAsync();
      if (generation !== generationRef.current) {
        return;
      }
      setIsPlaying(true);
      setFailed(false);
    } catch (error) {
      logger.error('Ошибка воспроизведения аудио трекера', error);
      setIsPlaying(false);
      setFailed(true);
      Alert.alert('Не удалось воспроизвести', 'Файл записи недоступен или повреждён');
    } finally {
      if (generation === generationRef.current) {
        setIsLoading(false);
      }
    }
  };

  const progress = durationMillis > 0 ? Math.min(1, positionMillis / durationMillis) : 0;

  return (
    <Pressable
      style={[
        styles.container,
        {
          backgroundColor: theme.overlay.fill,
          borderColor: theme.overlay.border,
        },
      ]}
      onPress={() => void togglePlayback()}
      disabled={isLoading}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Пауза' : 'Слушать аудио'}
    >
      <Feather
        name={isPlaying ? 'pause' : 'play'}
        size={18}
        color={theme.text.primary}
      />
      <View style={styles.textBlock}>
        <Text style={[styles.title, { color: theme.text.primary }]}>
          {failed ? 'Запись недоступна' : 'Аудиозапись'}
        </Text>
        {fileName ? (
          <Text style={[styles.subtitle, { color: theme.text.secondary }]} numberOfLines={1}>
            {fileName}
          </Text>
        ) : null}
        <View style={[styles.progressTrack, { backgroundColor: theme.overlay.muted }]}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.round(progress * 100)}%`, backgroundColor: theme.text.accent },
            ]}
          />
        </View>
        <Text style={[styles.subtitle, { color: theme.text.secondary }]}>
          {formatClock(positionMillis)}
          {durationMillis > 0 ? ` / ${formatClock(durationMillis)}` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 4,
    borderWidth: 1,
  },
  textBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 14,
  },
  subtitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: 4,
  },
});
