import { differenceInCalendarDays, startOfDay } from 'date-fns';

import type { ParcelEntry } from '@/types/parcels';
import { formatCount, pluralize } from '@/utils/inflection';

import { formatParcelDateShort, fromParcelDateKey } from '@/utils/parcels/dates';
import type { ParcelServiceRange, ParcelStatItem } from '@/utils/parcels/types';

function isDispatched(entry: ParcelEntry): boolean {
  return (entry.status === 'sent' || entry.status === 'received') && Boolean(entry.sentDate);
}

function isWithinRange(dateKey: string, range: ParcelServiceRange): boolean {
  if (!range.start || !range.end) {
    return true;
  }
  const date = fromParcelDateKey(dateKey);
  const start = startOfDay(range.start);
  const end = startOfDay(range.end);
  return date >= start && date <= end;
}

export function lastDispatchedDate(entries: ParcelEntry[]): string | null {
  let latest: string | null = null;
  for (const entry of entries) {
    if (!isDispatched(entry) || !entry.sentDate) {
      continue;
    }
    if (!latest || entry.sentDate > latest) {
      latest = entry.sentDate;
    }
  }
  return latest;
}

function formatDaysAgo(days: number): string {
  if (days <= 0) {
    return 'сегодня';
  }
  return `${formatCount(days, 'day')} назад`;
}

export function getParcelStats(
  entries: ParcelEntry[],
  range: ParcelServiceRange = { start: null, end: null },
  now: Date = new Date(),
): ParcelStatItem[] {
  const dispatched = entries.filter(
    (entry) => isDispatched(entry) && entry.sentDate && isWithinRange(entry.sentDate, range),
  );
  const parcelsSent = dispatched.filter((entry) => entry.kind === 'parcel').length;
  const handoversSent = dispatched.filter((entry) => entry.kind === 'handover').length;
  const packing = entries.filter((entry) => entry.status === 'packing').length;
  const inTransit = entries.filter((entry) => entry.status === 'sent').length;
  const lastDate = lastDispatchedDate(dispatched);

  let lastValue = '—';
  let lastSub: string | undefined;
  if (lastDate) {
    lastValue = formatParcelDateShort(lastDate);
    lastSub = formatDaysAgo(differenceInCalendarDays(startOfDay(now), fromParcelDateKey(lastDate)));
  }

  const sentSub =
    dispatched.length === 0
      ? undefined
      : `${parcelsSent} ${pluralizeParcels(parcelsSent)} · ${handoversSent} ${pluralizeHandovers(handoversSent)}`;

  return [
    {
      label: 'Ушло за службу',
      value: String(dispatched.length),
      subValue: sentSub,
    },
    {
      label: 'Собираю',
      value: String(packing),
    },
    {
      label: 'В пути',
      value: String(inTransit),
    },
    {
      label: 'Последняя',
      value: lastValue,
      subValue: lastSub,
    },
  ];
}

function pluralizeParcels(count: number): string {
  return pluralize(count, 'посылка', 'посылки', 'посылок');
}

function pluralizeHandovers(count: number): string {
  return pluralize(count, 'передачка', 'передачки', 'передачек');
}
