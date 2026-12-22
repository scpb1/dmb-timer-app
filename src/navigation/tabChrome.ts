import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';

/** Вложенные экраны, где нижний таббар и подложка под него скрыты. */
export const HIDDEN_TAB_BAR_ROUTES = new Set([
  'PersonalDiary',
  'LetterTheme',
  'LetterEditor',
  'Settings',
  'TimerSettings',
  'TimerPhoto',
  'ColorThemes',
]);

export function nestedTabRouteName(state: BottomTabBarProps['state']): string {
  const currentRoute = state.routes[state.index];
  return getFocusedRouteNameFromRoute(currentRoute) ?? currentRoute.name;
}

export function isMainTabChromeVisible(state: BottomTabBarProps['state']): boolean {
  return !HIDDEN_TAB_BAR_ROUTES.has(nestedTabRouteName(state));
}

export function isContentBottomFadeVisible(state: BottomTabBarProps['state']): boolean {
  if (!isMainTabChromeVisible(state)) {
    return false;
  }
  return state.routes[state.index].name !== 'Home';
}