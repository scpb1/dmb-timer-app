import { useEffect } from 'react';
import { useFonts } from 'expo-font';

import { loadUserDiaryFonts } from '@/services/userFonts';
import { registerUserDiaryFonts } from '@/utils/diaryFonts';
import { logger } from '@/utils/logger';

/** Загружает шрифты из assets/fonts/ и папки пользовательских шрифтов */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    'dmb-timer-sans': require('../../assets/fonts/dmb-timer-sans.ttf'),
    'dmb-timer-sans-Light': require('../../assets/fonts/dmb-timer-sans-Light.ttf'),
    'dmb-timer-sans-Bold': require('../../assets/fonts/dmb-timer-sans-Bold.ttf'),
    'BlackOpsOne-Regular': require('../../assets/fonts/BlackOpsOne-Regular.otf'),
  });

  useEffect(() => {
    if (error) {
      logger.error('Не удалось загрузить шрифты из assets/fonts/', error);
    }
  }, [error]);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    void loadUserDiaryFonts()
      .then(registerUserDiaryFonts)
      .catch((loadError) => {
        logger.error('Не удалось загрузить пользовательские шрифты', loadError);
      });
  }, [loaded]);

  return loaded;
}
