import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';

import { getColorTheme } from '@/theme/themes';
import type { AppColorTheme, ColorThemeId } from '@/theme/tokens';

import { themeToCssVariables } from './themeCss';

interface WebThemeContextValue {
  theme: AppColorTheme;
  themeId: ColorThemeId;
  setThemeId: (id: ColorThemeId) => void;
}

const WebThemeContext = createContext<WebThemeContextValue | null>(null);

export function WebThemeProvider({
  themeId,
  onThemeIdChange,
  children,
}: {
  themeId: ColorThemeId;
  onThemeIdChange: (id: ColorThemeId) => void;
  children: ReactNode;
}) {
  const theme = useMemo(() => getColorTheme(themeId), [themeId]);

  useEffect(() => {
    const vars = themeToCssVariables(theme);
    const root = document.documentElement;
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }
    root.dataset.colorScheme = theme.scheme;
  }, [theme]);

  const setThemeId = useCallback(
    (id: ColorThemeId) => {
      onThemeIdChange(id);
    },
    [onThemeIdChange],
  );

  const value = useMemo(
    () => ({ theme, themeId, setThemeId }),
    [theme, themeId, setThemeId],
  );

  return <WebThemeContext.Provider value={value}>{children}</WebThemeContext.Provider>;
}

export function useWebTheme(): WebThemeContextValue {
  const ctx = useContext(WebThemeContext);
  if (!ctx) {
    throw new Error('useWebTheme outside provider');
  }
  return ctx;
}