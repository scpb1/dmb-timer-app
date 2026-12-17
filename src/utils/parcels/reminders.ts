import {
  addDays,
  differenceInCalendarDays,
  isAfter,
  setHours,
  setMilliseconds,
  setMinutes,
  setSeconds,
  startOfDay,
} from 'date-fns';

import { PARCEL_REMINDER_HOUR, type ParcelEntry, type ParcelReminderInterval, type ParcelSettings } from '@/types/parcels';
import { formatCount } from '@/utils/inflection';

import { fromParcelDateKey, toParcelDateKey } from '@/utils/parcels/dates';
import { lastDispatchedDate } from '@/utils/parcels/stats';
import type { ParcelReminderPlan } from '@/utils/parcels/types';

function atReminderHour(date: Date): Date {
  return setMilliseconds(
    setSeconds(setMinutes(setHours(startOfDay(date), PARCEL_REMINDER_HOUR), 0), 0),
    0,
  );
}

export function reminderIntervalLabel(interval: ParcelReminderInterval): string {
  return formatCount(interval, 'day');
}

function reminderAnchorKey(lastDate: string | null, serviceStart: Date | null): string | null {
  if (lastDate) {
    return lastDate;
  }
  if (!serviceStart) {
    return null;
  }
  return toParcelDateKey(serviceStart);
}

export function getParcelReminderPlan(
  entries: ParcelEntry[],
  settings: ParcelSettings,
  serviceStart: Date | null,
  now: Date = new Date(),
  serviceEnd: Date | null = null,
  remindedAnchor: string | null = null,
): ParcelReminderPlan {
  const lastDate = lastDispatchedDate(entries);
  const anchorKey = reminderAnchorKey(lastDate, serviceStart);
  const anchorId = anchorKey ? `${anchorKey}:${settings.reminderIntervalDays}` : null;
  const daysSinceDispatch =
    lastDate == null ? null : differenceInCalendarDays(startOfDay(now), fromParcelDateKey(lastDate));
  const dueAt = anchorKey
    ? atReminderHour(addDays(fromParcelDateKey(anchorKey), settings.reminderIntervalDays))
    : null;
  const base: ParcelReminderPlan = {
    lastDispatchedDate: lastDate,
    daysSinceDispatch,
    overdue: false,
    fireAt: null,
    anchorId,
    dueAt,
  };

  const serviceIsOver =
    serviceEnd != null && isAfter(startOfDay(now), startOfDay(serviceEnd));
  if (serviceIsOver || !settings.reminderEnabled || !anchorKey || !dueAt) {
    return base;
  }

  const overdue = startOfDay(now) >= startOfDay(dueAt);
  if (now < dueAt) {
    return { ...base, overdue, fireAt: dueAt };
  }

  const alreadyReminded = remindedAnchor === anchorId;
  if (alreadyReminded) {
    return { ...base, overdue, fireAt: null };
  }

  const todayFire = atReminderHour(now);
  const fireAt = now < todayFire ? todayFire : atReminderHour(addDays(now, 1));
  return { ...base, overdue, fireAt };
}

export function parcelReminderBannerText(plan: ParcelReminderPlan): string | null {
  if (!plan.overdue) {
    return null;
  }
  if (plan.lastDispatchedDate && plan.daysSinceDispatch != null) {
    return `Уже ${formatCount(plan.daysSinceDispatch, 'day')} без посылки или передачки`;
  }
  return 'Пора отправить первую посылку или отнести передачку';
}

export function parcelReminderNotificationCopy(plan: ParcelReminderPlan): {
  title: string;
  body: string;
} {
  if (!plan.lastDispatchedDate) {
    return {
      title: 'Посылка для него',
      body: 'Собери первую посылку или передачку. Ему будет легче ждать, если что-то уже в пути.',
    };
  }

  const days =
    plan.fireAt != null
      ? differenceInCalendarDays(startOfDay(plan.fireAt), fromParcelDateKey(plan.lastDispatchedDate))
      : plan.daysSinceDispatch;
  if (days == null) {
    return {
      title: 'Посылка для него',
      body: 'Собери первую посылку или передачку. Ему будет легче ждать, если что-то уже в пути.',
    };
  }

  return {
    title: 'Посылка для него',
    body: `Уже ${formatCount(days, 'day')} ничего не уходило. Собери коробочку — ему это важно.`,
  };
}
