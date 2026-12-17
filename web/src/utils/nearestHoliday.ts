import { startOfDay } from 'date-fns';

import { DEFAULT_HOLIDAYS_STORAGE, type DisplayHoliday } from '@/types/holidays';
import { buildDisplayHolidays } from '@/utils/holidayCalculations';
import type { HolidaysStorage } from '@/types/holidays';

import { parseStoredDate } from '../storage/dates';

export function nearestHolidayInService(
  enlistmentIso: string,
  demobilizationIso: string,
  storage: HolidaysStorage = DEFAULT_HOLIDAYS_STORAGE,
  now: Date = new Date(),
): DisplayHoliday | null {
  const range = {
    start: parseStoredDate(enlistmentIso),
    end: parseStoredDate(demobilizationIso),
  };
  const today = startOfDay(now);
  const holidays = buildDisplayHolidays(storage, now, range);
  const upcoming = holidays
    .filter((h) => startOfDay(h.date) >= today)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  return upcoming[0] ?? null;
}