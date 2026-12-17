import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { layout } from '@/theme';

interface ScreenPageTabsProps {
  children: ReactNode;
}

/** Панель вкладок страницы. Стоит сразу под заголовком, с теми же боковыми отступами. */
export function ScreenPageTabs({ children }: ScreenPageTabsProps) {
  return <View style={styles.tabs}>{children}</View>;
}

const styles = StyleSheet.create({
  tabs: {
    marginTop: layout.pageTabsMarginTop,
    marginBottom: layout.pageTabsMarginBottom,
    paddingHorizontal: layout.screenPadding,
    gap: layout.pageTabsGap,
  },
});
