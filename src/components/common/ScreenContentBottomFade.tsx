import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContentFadeGradient } from '@/components/common/ScreenContentFadeGradient';
import { layout } from '@/theme/layout';
import { useColorTheme } from '@/theme';
import { subscribeScreenBottomFade } from '@/utils/screenBottomFade';

interface ScreenContentBottomFadeProps {
  visible: boolean;
}

/** Растворяет нижний край прокрутки перед зоной под плавающий таббар. */
export function ScreenContentBottomFade({ visible }: ScreenContentBottomFadeProps) {
  const { theme } = useColorTheme();
  const [hiddenAtPageBottom, setHiddenAtPageBottom] = useState(false);

  useEffect(() => subscribeScreenBottomFade(setHiddenAtPageBottom), []);

  if (!visible || hiddenAtPageBottom) {
    return null;
  }

  return (
    <View
      style={[
        styles.fade,
        { height: layout.contentBottomFadeHeight, bottom: layout.tabBarScrollClearance },
      ]}
      pointerEvents="none"
    >
      <ScreenContentFadeGradient edge="bottom" colors={theme.colors} />
    </View>
  );
}

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});