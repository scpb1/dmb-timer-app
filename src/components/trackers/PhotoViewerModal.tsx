import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { ResizeMode, Video } from 'expo-av';
import { Feather } from '@expo/vector-icons';

import type { MeetingMediaItem } from '@/types/trackers';
import { typography } from '@/theme/typography';

interface PhotoViewerModalProps {
  visible: boolean;
  items: MeetingMediaItem[];
  initialIndex?: number;
  onClose: () => void;
}

export function PhotoViewerModal({
  visible,
  items,
  initialIndex = 0,
  onClose,
}: PhotoViewerModalProps) {
  const scrollRef = useRef<ScrollView>(null);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setCurrentIndex(initialIndex);
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ x: initialIndex * screenWidth, animated: false });
    });
  }, [visible, initialIndex, screenWidth]);

  const handleMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
    setCurrentIndex(index);
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.topBar}>
          <Text style={styles.counter}>
            {currentIndex + 1} / {items.length}
          </Text>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Закрыть"
          >
            <Feather name="x" size={24} color="#fff" />
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          style={[styles.carousel, { height: screenHeight * 0.72 }]}
        >
          {items.map((item, index) => (
            <View
              key={`${item.type}-${item.uri}-${index}`}
              style={[styles.slide, { width: screenWidth, height: screenHeight * 0.72 }]}
            >
              {item.type === 'video' ? (
                currentIndex === index && visible ? (
                  <Video
                    source={{ uri: item.uri }}
                    style={[styles.media, { width: screenWidth - 32, height: screenHeight * 0.68 }]}
                    resizeMode={ResizeMode.CONTAIN}
                    useNativeControls
                    shouldPlay={visible}
                  />
                ) : (
                  <View style={[styles.media, { width: screenWidth - 32, height: screenHeight * 0.68 }]} />
                )
              ) : (
                <Image
                  source={{ uri: item.uri }}
                  style={[styles.media, { width: screenWidth - 32, height: screenHeight * 0.68 }]}
                  contentFit="contain"
                />
              )}
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 12,
  },
  counter: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    color: '#fff',
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  carousel: {
    flexGrow: 0,
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  media: {
    backgroundColor: '#000',
  },
});
