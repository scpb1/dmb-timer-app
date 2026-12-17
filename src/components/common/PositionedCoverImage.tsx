import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import { useImageSizeState } from '@/hooks/useImageSize';
import { coverImageFrame } from '@/utils/coverImageFrame';

interface PositionedCoverImageProps {
  uri: string;
  focusX: number;
  focusY: number;
  style?: StyleProp<ViewStyle>;
  width?: number;
  height?: number;
  /** Кэш expo-image. Для карточек, которые снимает view-shot, оставляйте выключенным. */
  cached?: boolean;
  /** Не показывать кадр, пока не известен сдвиг. Иначе фото прыгает с центра на фокус. */
  precise?: boolean;
  onReady?: () => void;
}

/** Фото в режиме cover со сдвигом кадра, а не только по центру. */
export function PositionedCoverImage({
  uri,
  focusX,
  focusY,
  style,
  width,
  height,
  cached = false,
  precise = false,
  onReady,
}: PositionedCoverImageProps) {
  const { size: imageSize, failed } = useImageSizeState(uri);
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null);
  const readyUri = useRef<string | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const notifyReady = () => {
    if (readyUri.current === uri) {
      return;
    }
    readyUri.current = uri;
    onReadyRef.current?.();
  };

  const container =
    width && height && width > 0 && height > 0 ? { width, height } : layout;
  const frame =
    container && imageSize ? coverImageFrame(container, imageSize, focusX, focusY) : null;
  const hold = precise && !frame && !failed;

  useEffect(() => {
    readyUri.current = null;
  }, [uri]);

  const frameStyle = frame
    ? {
        position: 'absolute' as const,
        width: frame.width,
        height: frame.height,
        left: frame.left,
        top: frame.top,
      }
    : StyleSheet.absoluteFill;

  return (
    <View
      style={[styles.clip, style]}
      onLayout={(event) => {
        if (width && height) {
          return;
        }
        const next = {
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        };
        setLayout((prev) =>
          prev && prev.width === next.width && prev.height === next.height ? prev : next,
        );
      }}
    >
      {hold ? null : frame && cached ? (
        <ExpoImage
          source={{ uri }}
          cachePolicy="memory-disk"
          contentFit="fill"
          onLoad={notifyReady}
          onError={notifyReady}
          style={frameStyle}
        />
      ) : hold ? null : frame ? (
        <Image
          source={{ uri }}
          onLoad={notifyReady}
          onError={notifyReady}
          style={frameStyle}
        />
      ) : cached ? (
        <ExpoImage
          source={{ uri }}
          cachePolicy="memory-disk"
          contentFit="cover"
          onLoad={notifyReady}
          onError={notifyReady}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Image
          source={{ uri }}
          resizeMode="cover"
          onLoad={notifyReady}
          onError={notifyReady}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
});
