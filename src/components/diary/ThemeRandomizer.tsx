import { useEffect, useRef } from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  DIARY_THEME_EDGE_FADE,
  DIARY_THEME_SLOT_HEIGHT,
  DIARY_THEME_SPIN_DURATION_MS,
  DIARY_THEME_SPIN_TICKS,
  type LetterTheme,
} from '@/types/diary';
import { buildThemeSpinSequence } from '@/utils/letterThemes';
import { typography } from '@/theme/typography';

const WINDOW_HEIGHT = DIARY_THEME_SLOT_HEIGHT + DIARY_THEME_EDGE_FADE * 2;

interface ThemeRandomizerProps {
  pool: LetterTheme[];
  winner: LetterTheme;
  spin: boolean;
  textStyle?: StyleProp<TextStyle>;
  onSettled: () => void;
}

export function ThemeRandomizer({
  pool,
  winner,
  spin,
  textStyle,
  onSettled,
}: ThemeRandomizerProps) {
  const sequenceRef = useRef(
    spin && pool.length > 1
      ? buildThemeSpinSequence(pool, winner, DIARY_THEME_SPIN_TICKS)
      : [winner],
  );
  const sequence = sequenceRef.current;
  const translateY = useSharedValue(0);
  const cancelled = useSharedValue(0);

  useEffect(() => {
    cancelled.value = 0;

    if (sequence.length <= 1) {
      onSettled();
      return;
    }

    translateY.value = 0;
    translateY.value = withTiming(
      -(sequence.length - 1) * DIARY_THEME_SLOT_HEIGHT,
      {
        duration: DIARY_THEME_SPIN_DURATION_MS,
        easing: Easing.bezier(0.05, 0.78, 0.12, 1),
      },
      (finished) => {
        if (finished && cancelled.value === 0) {
          runOnJS(onSettled)();
        }
      },
    );

    return () => {
      cancelled.value = 1;
    };
    // Компонент монтируется заново на каждый прогон (key=runId).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <View
      style={styles.window}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`«${winner.title}»`}
    >
      <Animated.View style={reelStyle} pointerEvents="none">
        <View style={styles.edgeSpacer} />
        {sequence.map((item, index) => (
          <SlotRow
            key={`${item.id}-${index}`}
            index={index}
            title={item.title}
            textStyle={textStyle}
            translateY={translateY}
          />
        ))}
        <View style={styles.edgeSpacer} />
      </Animated.View>
    </View>
  );
}

function SlotRow({
  index,
  title,
  textStyle,
  translateY,
}: {
  index: number;
  title: string;
  textStyle?: StyleProp<TextStyle>;
  translateY: SharedValue<number>;
}) {
  const fadeStyle = useAnimatedStyle(() => {
    const itemCenter =
      DIARY_THEME_EDGE_FADE + index * DIARY_THEME_SLOT_HEIGHT + DIARY_THEME_SLOT_HEIGHT / 2 + translateY.value;
    const distance = Math.abs(itemCenter - WINDOW_HEIGHT / 2);
    return {
      opacity: interpolate(distance, [0, 20, 48, 78], [1, 1, 0.18, 0], Extrapolation.CLAMP),
    };
  });

  return (
    <Animated.View style={[styles.slot, fadeStyle]}>
      <Text style={[styles.title, textStyle]} numberOfLines={3}>
        {`«${title}»`}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  window: {
    width: '100%',
    height: WINDOW_HEIGHT,
    overflow: 'hidden',
  },
  edgeSpacer: {
    height: DIARY_THEME_EDGE_FADE,
  },
  slot: {
    height: DIARY_THEME_SLOT_HEIGHT,
    justifyContent: 'center',
  },
  title: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 26,
    lineHeight: 34,
    textAlign: 'center',
  },
});
