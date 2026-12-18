import { DEFAULT_LIGHT_THEME_ID, isColorThemeId } from '@/theme/themes';
import type { ColorThemeId } from '@/theme/tokens';
import {
  DEFAULT_HOLIDAYS_STORAGE,
  type HolidaysStorage,
} from '@/types/holidays';
import {
  DEFAULT_TIMER_SETTINGS,
  type CustomTimerRecord,
  type TimerSettings,
} from '@/types/timer';

export const STORAGE_KEY = 'dmb-timer-web';
export const STORAGE_SCHEMA_VERSION = 1;

export type ActiveTimerId = 'service' | string;

/** Поля, которые пишет и простая, и полная версия. */
export interface WebStorageCore {
  schemaVersion: number;
  enlistmentDate: string | null;
  demobilizationDate: string | null;
  partnerName: string;
  themeId: ColorThemeId;
  /** Сколько медалей уже видели. null — ещё не открывали, праздника не будет. */
  medalsSeenCount: number | null;
  medalNotificationsEnabled: boolean;
  /** Момент, после которого пропущенные медали ещё можно показать. */
  medalNotifyCursor: number | null;
}

/** Дописывает только полная версия (и dev-флаг ?full=1). */
export interface WebStorageFullExtras {
  customTimers: CustomTimerRecord[];
  activeTimerId: ActiveTimerId;
  timerSettings: Pick<
    TimerSettings,
    | 'timerType'
    | 'progressBarMode'
    | 'centerDisplay'
    | 'statCardMode'
    | 'timerUpcomingPreview'
    | 'timerUpcomingPinnedRef'
    | 'percentDecimalPlaces'
  >;
  holidays: HolidaysStorage;
  installPromoDismissed: boolean;
}

export type WebStorage = WebStorageCore & Partial<WebStorageFullExtras>;

export function createDefaultStorage(): WebStorage {
  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    enlistmentDate: null,
    demobilizationDate: null,
    partnerName: '',
    themeId: DEFAULT_LIGHT_THEME_ID,
    medalsSeenCount: null,
    medalNotificationsEnabled: false,
    medalNotifyCursor: null,
  };
}

function parseIsoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  return value;
}

export function parseStorage(raw: string | null): WebStorage {
  const base = createDefaultStorage();
  if (!raw) {
    return base;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<WebStorage>;
    if (parsed.schemaVersion !== STORAGE_SCHEMA_VERSION) {
      return base;
    }

    const themeId =
      typeof parsed.themeId === 'string' && isColorThemeId(parsed.themeId)
        ? parsed.themeId
        : base.themeId;

    const storage: WebStorage = {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      enlistmentDate: parseIsoDate(parsed.enlistmentDate),
      demobilizationDate: parseIsoDate(parsed.demobilizationDate),
      partnerName: typeof parsed.partnerName === 'string' ? parsed.partnerName : '',
      themeId,
      medalsSeenCount:
        typeof parsed.medalsSeenCount === 'number' && parsed.medalsSeenCount >= 0
          ? Math.floor(parsed.medalsSeenCount)
          : null,
      medalNotificationsEnabled: parsed.medalNotificationsEnabled === true,
      medalNotifyCursor:
        typeof parsed.medalNotifyCursor === 'number' ? parsed.medalNotifyCursor : null,
    };

    if (Array.isArray(parsed.customTimers)) {
      storage.customTimers = parsed.customTimers.filter(
        (item): item is CustomTimerRecord =>
          !!item &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.startDate === 'string' &&
          typeof item.endDate === 'string',
      );
    }
    if (typeof parsed.activeTimerId === 'string') {
      storage.activeTimerId = parsed.activeTimerId;
    }
    if (parsed.timerSettings && typeof parsed.timerSettings === 'object') {
      storage.timerSettings = {
        ...DEFAULT_TIMER_SETTINGS,
        ...parsed.timerSettings,
      };
    }
    if (parsed.holidays && typeof parsed.holidays === 'object') {
      storage.holidays = {
        deletedIds: Array.isArray(parsed.holidays.deletedIds)
          ? parsed.holidays.deletedIds
          : [],
        overrides:
          parsed.holidays.overrides && typeof parsed.holidays.overrides === 'object'
            ? parsed.holidays.overrides
            : {},
        customHolidays: Array.isArray(parsed.holidays.customHolidays)
          ? parsed.holidays.customHolidays
          : [],
      };
    }
    if (typeof parsed.installPromoDismissed === 'boolean') {
      storage.installPromoDismissed = parsed.installPromoDismissed;
    }

    return storage;
  } catch {
    return base;
  }
}

export function serializeStorage(storage: WebStorage): string {
  return JSON.stringify(storage);
}

export function hasValidServiceDates(storage: WebStorage): boolean {
  return storage.enlistmentDate !== null && storage.demobilizationDate !== null;
}

export function holidaysStorageForMode(
  storage: WebStorage,
  fullMode: boolean,
): HolidaysStorage {
  if (fullMode && storage.holidays) {
    return storage.holidays;
  }
  return DEFAULT_HOLIDAYS_STORAGE;
}