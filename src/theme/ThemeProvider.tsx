import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';

import { CONFIG_KEYS } from '@/types/config';
import { setConfig } from '@/services/database';
import { logger } from '@/utils/logger';
import { DEFAULT_LIGHT_THEME_ID, getColorTheme } from './themes';
import type { AppColorTheme, ColorThemeId, ColorTokens } from './tokens';

interface ColorThemeContextValue {
  theme: AppColorTheme;
  themeId: ColorThemeId;
  colors: ColorTokens;
  setColorTheme: (id: ColorThemeId) => Promise<void>;
}

const ColorThemeContext = createContext<ColorThemeContextValue | null>(null);

const fallbackTheme = getColorTheme(DEFAULT_LIGHT_THEME_ID);

export function ThemeProvider({
  children,
  initialThemeId = DEFAULT_LIGHT_THEME_ID,
  statusBar = true,
}: {
  children: ReactNode;
  /** Уже прочитанный из базы id. Первый кадр рисуется с ним, без вспышки темы по умолчанию. */
  initialThemeId?: ColorThemeId;
  /** Вложенный просмотр чужой темы не должен перекрашивать строку состояния. */
  statusBar?: boolean;
}) {
  const [themeId, setThemeId] = useState<ColorThemeId>(initialThemeId);
  // Корневой провайдер сам хранит тему. Вложенный (превью виджета) должен
  // следовать за initialThemeId: иначе цвет меняется только при первом выборе.
  const resolvedThemeId = statusBar ? themeId : initialThemeId;

  const setColorTheme = useCallback(async (id: ColorThemeId) => {
    setThemeId(id);
    if (!statusBar) {
      return;
    }
    try {
      await setConfig(CONFIG_KEYS.COLOR_THEME_ID, id);
      const { refreshHomeWidgets } = require('@/utils/timerWidget') as typeof import('@/utils/timerWidget');
      void refreshHomeWidgets();
    } catch (error) {
      logger.error('Не удалось сохранить цветовую тему', error);
    }
  }, [statusBar]);

  const theme = getColorTheme(resolvedThemeId);
  const value = useMemo(
    () => ({
      theme,
      themeId: resolvedThemeId,
      colors: theme.colors,
      setColorTheme,
    }),
    [theme, resolvedThemeId, setColorTheme],
  );

  return (
    <ColorThemeContext.Provider value={value}>
      {statusBar ? <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} /> : null}
      {children}
    </ColorThemeContext.Provider>
  );
}

export function useColorTheme(): ColorThemeContextValue {
  const context = useContext(ColorThemeContext);
  if (!context) {
    return {
      theme: fallbackTheme,
      themeId: fallbackTheme.id,
      colors: fallbackTheme.colors,
      setColorTheme: async () => undefined,
    };
  }
  return context;
}

export function useAppTheme(): ColorTokens {
  return useColorTheme().colors;
}
