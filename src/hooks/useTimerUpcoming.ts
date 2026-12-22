import { useCallback, useEffect, useMemo, useState } from 'react';

import { registerMemoryCacheReset } from '@/services/memoryCaches';
import { CONFIG_KEYS } from '@/types/config';
import type { DisplayEvent } from '@/types/events';
import type { DisplayHoliday } from '@/types/holidays';
import type { TimerSettings } from '@/types/timer';
import { getConfig, setConfig } from '@/services/database';
import { loadDddCountMode } from '@/services/timerSettingsRepository';
import {
  buildDisplayEvents,
  formatEventDate,
  getDefaultEventListIds,
  migrateEventsStorageDefaultList,
  parseEventsStorage,
} from '@/utils/eventCalculations';
import {
  buildDisplayHolidays,
  formatHolidayDate,
  parseHolidaysStorage,
} from '@/utils/holidayCalculations';
import {
  encodeTimerUpcomingRef,
  mergeTimerUpcomingItems,
  resolveTimerUpcomingItem,
  timerUpcomingDisplayName,
  type TimerUpcomingItem,
  type TimerUpcomingRef,
} from '@/utils/timerUpcoming';
import { loadTimerRecords } from '@/utils/timerRecords';
import { logger } from '@/utils/logger';

export interface TimerUpcomingPinOption {
  value: TimerUpcomingRef;
  label: string;
}

interface UseTimerUpcomingResult {
  isLoading: boolean;
  /** Для карточки под таймером (null, если режим «не показывать») */
  item: TimerUpcomingItem | null;
  /** Для вида «Рамка» — всегда ближайшее или закреплённое */
  frameItem: TimerUpcomingItem | null;
  pinOptions: TimerUpcomingPinOption[];
  events: DisplayEvent[];
  holidays: DisplayHoliday[];
  /** «Список событий по умолчанию» для армейского чеклиста */
  defaultListEventIds: string[];
  reload: () => Promise<void>;
}

function formatPinLabel(item: TimerUpcomingItem): string {
  const name = timerUpcomingDisplayName(item);
  const dateText =
    item.kind === 'event' ? formatEventDate(item.event.date) : formatHolidayDate(item.holiday);
  return `${name} · ${dateText}`;
}

interface UpcomingCache {
  events: DisplayEvent[];
  holidays: DisplayHoliday[];
  defaultListEventIds: string[];
}

let upcomingCache: UpcomingCache | null = null;
let upcomingInflight: Promise<UpcomingCache> | null = null;
let upcomingEpoch = 0;

registerMemoryCacheReset(() => {
  upcomingEpoch += 1;
  upcomingCache = null;
  upcomingInflight = null;
});

export function invalidateTimerUpcomingCache(): void {
  upcomingEpoch += 1;
  upcomingCache = null;
  upcomingInflight = null;
}

async function fetchUpcomingData(): Promise<UpcomingCache> {
  try {
    const [eventsRaw, holidaysRaw, timerRecords] = await Promise.all([
      getConfig(CONFIG_KEYS.EVENTS_DATA),
      getConfig(CONFIG_KEYS.HOLIDAYS_DATA),
      loadTimerRecords(),
    ]);

    if (!timerRecords.activeTimer) {
      return { events: [], holidays: [], defaultListEventIds: [] };
    }

    const range = {
      start: timerRecords.activeTimer.startDate,
      end: timerRecords.activeTimer.endDate,
    };
    const now = new Date();

    let eventsStorage = parseEventsStorage(eventsRaw);
    if (timerRecords.enlistmentDate && timerRecords.demobilizationDate) {
      const migration = migrateEventsStorageDefaultList(
        eventsStorage,
        timerRecords.enlistmentDate,
        timerRecords.demobilizationDate,
      );
      eventsStorage = migration.storage;
      if (migration.changed) {
        await setConfig(CONFIG_KEYS.EVENTS_DATA, JSON.stringify(eventsStorage));
      }
    }

    return {
      events: buildDisplayEvents(
        range.start,
        range.end,
        eventsStorage,
        now,
        await loadDddCountMode(),
      ),
      holidays: buildDisplayHolidays(parseHolidaysStorage(holidaysRaw), now, range),
      defaultListEventIds: getDefaultEventListIds(eventsStorage, range.start, range.end),
    };
  } catch (error) {
    logger.error('Ошибка загрузки ближайшего события для таймера', error);
    return { events: [], holidays: [], defaultListEventIds: [] };
  }
}

function loadUpcomingData(): Promise<UpcomingCache> {
  const epoch = upcomingEpoch;
  if (!upcomingInflight) {
    upcomingInflight = fetchUpcomingData()
      .then((data) => {
        if (epoch === upcomingEpoch) {
          upcomingCache = data;
        }
        return data;
      })
      .finally(() => {
        if (epoch === upcomingEpoch) {
          upcomingInflight = null;
        }
      });
  }
  return upcomingInflight;
}

/** Список виджетов прогревает события, чтобы настройка открылась уже с ними. */
export function prefetchTimerUpcoming(): void {
  void loadUpcomingData();
}

export function useTimerUpcoming(
  settings: Pick<TimerSettings, 'timerUpcomingPreview' | 'timerUpcomingPinnedRef' | 'dddCountMode'>,
): UseTimerUpcomingResult {
  const [events, setEvents] = useState<DisplayEvent[]>(() => upcomingCache?.events ?? []);
  const [holidays, setHolidays] = useState<DisplayHoliday[]>(() => upcomingCache?.holidays ?? []);
  const [defaultListEventIds, setDefaultListEventIds] = useState<string[]>(
    () => upcomingCache?.defaultListEventIds ?? [],
  );
  const [isLoading, setIsLoading] = useState(() => upcomingCache == null);

  const reload = useCallback(async () => {
    const data = await loadUpcomingData();
    setEvents(data.events);
    setHolidays(data.holidays);
    setDefaultListEventIds(data.defaultListEventIds);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadUpcomingData().then((data) => {
      if (cancelled) {
        return;
      }
      setEvents(data.events);
      setHolidays(data.holidays);
      setDefaultListEventIds(data.defaultListEventIds);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [settings.dddCountMode]);

  const pinOptions = useMemo(() => {
    return mergeTimerUpcomingItems(events, holidays)
      .filter((item) => {
        const isPast = item.kind === 'event' ? item.event.isPast : item.holiday.isPast;
        return !isPast;
      })
      .map((item) => ({
        value: encodeTimerUpcomingRef(item),
        label: formatPinLabel(item),
      }));
  }, [events, holidays]);

  const item = useMemo(
    () =>
      resolveTimerUpcomingItem(
        settings.timerUpcomingPreview,
        settings.timerUpcomingPinnedRef,
        events,
        holidays,
      ),
    [events, holidays, settings.timerUpcomingPinnedRef, settings.timerUpcomingPreview],
  );

  const frameItem = useMemo(() => {
    const mode =
      settings.timerUpcomingPreview === 'off' ? 'nearest' : settings.timerUpcomingPreview;
    return resolveTimerUpcomingItem(
      mode,
      settings.timerUpcomingPinnedRef,
      events,
      holidays,
    );
  }, [events, holidays, settings.timerUpcomingPinnedRef, settings.timerUpcomingPreview]);

  return {
    isLoading,
    item,
    frameItem,
    pinOptions,
    events,
    holidays,
    defaultListEventIds,
    reload,
  };
}
