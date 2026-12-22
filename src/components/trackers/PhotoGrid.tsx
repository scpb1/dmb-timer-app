import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { ResizeMode, Video } from 'expo-av';
import { Feather } from '@expo/vector-icons';

import type { MeetingMediaItem } from '@/types/trackers';
import { useAppTheme } from '@/theme';

interface PhotoGridProps {
  items: MeetingMediaItem[];
  onItemPress: (index: number) => void;
  onRemove?: (index: number) => void;
  editable?: boolean;
}

function VideoThumb({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (failed) {
    return (
      <View style={[styles.thumbnail, styles.videoThumb]}>
        <Feather name="play" size={22} color="#fff" />
      </View>
    );
  }

  return (
    <View style={styles.thumbnail}>
      <Video
        source={{ uri }}
        style={styles.thumbnail}
        resizeMode={ResizeMode.COVER}
        shouldPlay={false}
        isMuted
        onError={() => setFailed(true)}
      />
      <View style={styles.playBadge}>
        <Feather name="play" size={16} color="#fff" />
      </View>
    </View>
  );
}

export function PhotoGrid({ items, onItemPress, onRemove, editable = false }: PhotoGridProps) {
  const theme = useAppTheme();

  if (items.length === 0) {
    return null;
  }

  const confirmRemove = (index: number, type: MeetingMediaItem['type']) => {
    Alert.alert(
      type === 'video' ? 'Убрать видео?' : 'Убрать фото?',
      'Файл пропадёт из черновика. Вернуть его можно только повторным выбором.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Убрать', style: 'destructive', onPress: () => onRemove?.(index) },
      ],
    );
  };

  return (
    <View style={styles.grid}>
      {items.map((item, index) => (
        <View key={`${item.type}-${item.uri}-${index}`} style={styles.itemWrap}>
          <Pressable
            onPress={() => onItemPress(index)}
            accessibilityRole="button"
            accessibilityLabel={item.type === 'video' ? `Видео ${index + 1}` : `Фото ${index + 1}`}
          >
            {item.type === 'video' ? (
              <VideoThumb uri={item.uri} />
            ) : (
              <Image
                source={{ uri: item.uri }}
                style={[styles.thumbnail, { backgroundColor: theme.overlay.muted }]}
                contentFit="cover"
              />
            )}
          </Pressable>
          {editable && onRemove ? (
            <Pressable
              style={styles.removeButton}
              onPress={() => confirmRemove(index, item.type)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={item.type === 'video' ? `Удалить видео ${index + 1}` : `Удалить фото ${index + 1}`}
            >
              <Feather name="x" size={14} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  itemWrap: {
    position: 'relative',
  },
  thumbnail: {
    width: 88,
    height: 88,
    borderRadius: 4,
    overflow: 'hidden',
  },
  videoThumb: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(62, 54, 48, 0.72)',
  },
  playBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
