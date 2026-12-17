import { startOfDay } from 'date-fns';

import type { DisplayHoliday } from '@/types/holidays';
import type { TimerUpcomingPreviewMode } from '@/types/timer';

import { parseStoredDate } from '../storage/dates';

function nearest(holidays: DisplayHoliday[], now: Date): DisplayHoliday | null {
  const today = startOfDay(now);
  const sorted = [...holidays]
    .filter((h) => startOfDay(h.date) >= today)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  return sorted[0] ?? null;
}

function pinned(
  holidays: DisplayHoliday[],
  pinnedHolidayId: string,
  now: Date,
): DisplayHoliday | null {
  const today = startOfDay(now);
  const matches = holidays.filter((h) => h.id === pinnedHolidayId);
  if (matches.length === 0) {
    return null;
  }
  return (
    matches.find((h) => startOfDay(h.date) >= today) ?? matches[matches.length - 1] ?? null
  );
}

export function pickUpcomingHoliday(
  mode: TimerUpcomingPreviewMode,
  pinnedRef: string | null,
  holidays: DisplayHoliday[],
  now: Date = new Date(),
): DisplayHoliday | null {
  if (mode === 'off') {
    return null;
  }
  if (holidays.length === 0) {
    return null;
  }
  if (mode === 'nearest') {
    return nearest(holidays, now);
  }
  const holidayId = pinnedRef?.startsWith('holiday:')
    ? pinnedRef.slice('holiday:'.length)
    : pinnedRef;
  if (!holidayId) {
    return nearest(holidays, now);
  }
  return pinned(holidays, holidayId, now);
}

export function serviceRangeFromStorage(
  enlistmentIso: string,
  demobilizationIso: string,
): { start: Date; end: Date } {
  return {
    start: parseStoredDate(enlistmentIso),
    end: parseStoredDate(demobilizationIso),
  };
}