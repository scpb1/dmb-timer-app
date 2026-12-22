import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { useServicePicture } from '@/hooks/useServicePicture';
import { getCachedTimerSettings, loadDddCountMode } from '@/services/timerSettingsRepository';
import type { DddCountMode } from '@/types/timer';
import type { ServicePicture } from '@/utils/serviceRituals';

/** Даты службы и режим ддд для подписей дневника. На фокусе читает свежие значения. */
export function useDiaryServiceMarks(): {
  picture: ServicePicture | null;
  enlistmentDate: Date | null;
  demobilizationDate: Date | null;
  dddCountMode: DddCountMode;
} {
  const { picture } = useServicePicture();
  const [dddCountMode, setDddCountMode] = useState<DddCountMode>(
    () => getCachedTimerSettings()?.dddCountMode ?? 'calendar',
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void loadDddCountMode().then((mode) => {
        if (!cancelled) {
          setDddCountMode(mode);
        }
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return {
    picture,
    enlistmentDate: picture?.start ?? null,
    demobilizationDate: picture?.end ?? null,
    dddCountMode,
  };
}
