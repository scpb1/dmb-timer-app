import { DEFAULT_HOLIDAYS_STORAGE } from '@/types/holidays';
import { DEFAULT_TIMER_SETTINGS, SERVICE_TIMER_ID } from '@/types/timer';

import type { WebStorage } from './schema';

export function ensureFullStorageFields(storage: WebStorage): WebStorage {
  return {
    ...storage,
    customTimers: storage.customTimers ?? [],
    activeTimerId: storage.activeTimerId ?? SERVICE_TIMER_ID,
    timerSettings: storage.timerSettings ?? {
      timerType: DEFAULT_TIMER_SETTINGS.timerType,
      progressBarMode: DEFAULT_TIMER_SETTINGS.progressBarMode,
      centerDisplay: DEFAULT_TIMER_SETTINGS.centerDisplay,
      statCardMode: DEFAULT_TIMER_SETTINGS.statCardMode,
      timerUpcomingPreview: DEFAULT_TIMER_SETTINGS.timerUpcomingPreview,
      timerUpcomingPinnedRef: DEFAULT_TIMER_SETTINGS.timerUpcomingPinnedRef,
      percentDecimalPlaces: DEFAULT_TIMER_SETTINGS.percentDecimalPlaces,
    },
    holidays: storage.holidays ?? { ...DEFAULT_HOLIDAYS_STORAGE },
    installPromoDismissed: storage.installPromoDismissed ?? false,
  };
}