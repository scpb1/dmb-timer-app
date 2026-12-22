import { format, isFuture, startOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';

import type { CallEntry, MeetingEntry } from '@/types/trackers';
import { formatCallDuration, formatDurationShort } from '@/utils/durationFormat';
import {
  compareFinishedMeetings,
  compareUpcomingMeetings,
  formatMeetingListMeta,
  getMeetingDurationSeconds,
  isDateKey,
  isMeetingFinished,
  tryParseDateKey,
} from '@/utils/meetingTime';

export interface TrackerStatItem {
  label: string;
  value: string;
  subValue?: string;
  date?: string;
  entryId?: string;
}

function formatTrackerDate(dateKey: string): string {
  const parsed = tryParseDateKey(dateKey);
  if (!parsed) {
    return '—';
  }
  return format(parsed, 'd MMM yyyy', { locale: ru });
}

function validDateEntries<T extends { date: string }>(entries: T[]): T[] {
  return entries.filter((entry) => isDateKey(entry.date));
}

function latestCall(entries: CallEntry[]): CallEntry | undefined {
  return [...validDateEntries(entries)].sort((left, right) => {
    const dateCompare = left.date.localeCompare(right.date);
    if (dateCompare !== 0) {
      return dateCompare;
    }
    return left.createdAt.localeCompare(right.createdAt);
  }).at(-1);
}

export function getCallStats(entries: CallEntry[]): TrackerStatItem[] {
  const safeEntries = validDateEntries(entries).filter(
    (entry) => Number.isFinite(entry.durationSeconds) && entry.durationSeconds >= 0,
  );
  const totalCalls = safeEntries.length;
  const totalSeconds = safeEntries.reduce((sum, entry) => sum + entry.durationSeconds, 0);
  const averageSeconds = totalCalls > 0 ? Math.round(totalSeconds / totalCalls) : 0;
  const lastCall = latestCall(safeEntries);

  return [
    {
      label: 'Всего звонков',
      value: String(totalCalls),
    },
    {
      label: 'Общая длительность',
      value: formatDurationShort(totalSeconds),
    },
    {
      label: 'Средняя длительность',
      value: totalCalls > 0 ? formatCallDuration(averageSeconds) : '—',
    },
    {
      label: 'Последний звонок',
      value: lastCall ? formatTrackerDate(lastCall.date) : '—',
      subValue: lastCall ? formatCallDuration(lastCall.durationSeconds) : undefined,
      date: lastCall?.date,
      entryId: lastCall?.id,
    },
  ];
}

export function getMeetingStats(
  entries: MeetingEntry[],
  now: Date = new Date(),
): TrackerStatItem[] {
  const safeEntries = validDateEntries(entries);
  const totalMeetings = safeEntries.length;
  const totalSeconds = safeEntries.reduce(
    (sum, entry) => sum + (getMeetingDurationSeconds(entry) ?? 0),
    0,
  );

  const finished = safeEntries
    .filter((entry) => isMeetingFinished(entry, now))
    .sort(compareFinishedMeetings);
  const upcoming = safeEntries
    .filter((entry) => !isMeetingFinished(entry, now))
    .sort(compareUpcomingMeetings);

  const lastMeeting = finished.at(-1);
  const nearestMeeting = upcoming[0];

  const formatMeetingValue = (entry: MeetingEntry | undefined): string => {
    if (!entry) {
      return '—';
    }
    return formatTrackerDate(entry.date);
  };

  return [
    {
      label: 'Всего встреч',
      value: String(totalMeetings),
    },
    {
      label: 'Общая длительность',
      value: totalSeconds > 0 ? formatDurationShort(totalSeconds) : '—',
    },
    {
      label: 'Последняя встреча',
      value: formatMeetingValue(lastMeeting),
      subValue: lastMeeting ? formatMeetingListMeta(lastMeeting) : undefined,
      date: lastMeeting?.date,
      entryId: lastMeeting?.id,
    },
    {
      label: 'Ближайшая встреча',
      value: formatMeetingValue(nearestMeeting),
      subValue: nearestMeeting ? formatMeetingListMeta(nearestMeeting) : undefined,
      date: nearestMeeting?.date,
      entryId: nearestMeeting?.id,
    },
  ];
}

export function getEntryCountsByDate(entries: { date: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const entry of entries) {
    counts[entry.date] = (counts[entry.date] ?? 0) + 1;
  }
  return counts;
}

export function getEntriesForDate<T extends { date: string; createdAt?: string; startTime?: string }>(
  entries: T[],
  dateKey: string,
): T[] {
  return entries
    .filter((entry) => entry.date === dateKey)
    .sort((left, right) => {
      const leftTime = left.startTime ?? left.createdAt ?? '';
      const rightTime = right.startTime ?? right.createdAt ?? '';
      return leftTime.localeCompare(rightTime);
    });
}

export function isDateSelectable(date: Date, allowFuture = false): boolean {
  if (allowFuture) {
    return true;
  }
  return !isFuture(startOfDay(date));
}

