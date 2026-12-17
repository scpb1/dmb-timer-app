import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAppTheme } from '@/theme';

const PIECES = 36;

/** Короткий залп из прямоугольников. Без нативного модуля, чтобы не пересобирать клиент. */
export function ConfettiBurst({ burstId, onDone }: { burstId: number; onDone: () => void }) {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const colors = [theme.text.accent, theme.text.primary, theme.text.secondary];
  const pieces = Array.from({ length: PIECES }, (_, index) => ({
    id: index,
    left: (width * ((index * 37) % 100)) / 100,
    delay: (index % 8) * 40,
    drift: ((index % 7) - 3) * 28,
    color: colors[index % colors.length] ?? theme.text.accent,
    spin: index % 2 === 0 ? '220deg' : '-200deg',
    tall: index % 3 === 0,
  }));

  useEffect(() => {
    const timer = setTimeout(() => onDoneRef.current(), 1900);
    return () => clearTimeout(timer);
  }, [burstId]);

  return (
    <View pointerEvents="none" style={styles.layer}>
      {pieces.map((piece) => (
        <Piece key={`${burstId}-${piece.id}`} {...piece} />
      ))}
    </View>
  );
}

function Piece({
  left,
  delay,
  drift,
  color,
  spin,
  tall,
}: {
  left: number;
  delay: number;
  drift: number;
  color: string;
  spin: string;
  tall: boolean;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 1500,
      delay,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-24, 520] });
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift] });
  const opacity = progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] });
  const rotate = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', spin] });

  return (
    <Animated.View
      style={[
        styles.piece,
        tall ? styles.pieceTall : null,
        {
          left,
          backgroundColor: color,
          opacity,
          transform: [{ translateY }, { translateX }, { rotate }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  piece: {
    position: 'absolute',
    top: 0,
    width: 8,
    height: 12,
    borderRadius: 1,
  },
  pieceTall: {
    width: 6,
    height: 16,
  },
});
