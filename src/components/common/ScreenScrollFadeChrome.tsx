import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContentTopFade } from '@/components/common/ScreenContentTopFade';

interface ScreenScrollFadeChromeProps {
  children: ReactNode;
}

/** Обёртка списка: верхний градиент поверх контента, не ловит касания. */
export function ScreenScrollFadeChrome({ children }: ScreenScrollFadeChromeProps) {
  return (
    <View style={styles.shell}>
      <ScreenContentTopFade />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    position: 'relative',
  },
});