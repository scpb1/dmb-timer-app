import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContentFadeGradient } from '@/components/common/ScreenContentFadeGradient';
import { layout } from '@/theme/layout';
import { useColorTheme } from '@/theme';
import { subscribeScreenTopFade } from '@/utils/screenTopFade';

/** Растворяет верхний край прокрутки под панелью вкладок. */
export function ScreenContentTopFade() {
  const { theme } = useColorTheme();
  const [hiddenAtPageTop, setHiddenAtPageTop] = useState(true);

  useEffect(() => subscribeScreenTopFade(setHiddenAtPageTop), []);

  if (hiddenAtPageTop) {
    return null;
  }

  return (
    <View style={styles.fade} pointerEvents="none">
      <ScreenContentFadeGradient edge="top" colors={theme.colors} />
    </View>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: layout.contentBottomFadeHeight,
    zIndex: 2,
  },
});