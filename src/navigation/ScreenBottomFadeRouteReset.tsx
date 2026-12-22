import { useEffect } from 'react';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

import { resetScreenBottomFade } from '@/utils/screenBottomFade';
import { resetScreenTopFade } from '@/utils/screenTopFade';

export function ScreenBottomFadeRouteReset({ tabState }: { tabState: BottomTabBarProps['state'] }) {
  const routeKey = tabState.routes[tabState.index].key;

  useEffect(() => {
    resetScreenBottomFade();
    resetScreenTopFade();
  }, [routeKey]);

  return null;
}