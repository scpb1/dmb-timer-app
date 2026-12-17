import { setHours, setMilliseconds, setMinutes, setSeconds, startOfDay } from 'date-fns';

import type { NotificationScheduleRequest } from '@/services/notifications/notificationPlan';
import { listMedals } from '@/utils/serviceRituals';

export const MEDAL_NOTIFICATION_PREFIX = 'medal:';
export const MEDAL_NOTIFICATION_LIMIT = 12;
export const MEDAL_CHANNEL_ID = 'medals';

function morningOf(date: Date): Date {
  return setMilliseconds(setSeconds(setMinutes(setHours(startOfDay(date), 9), 0), 0), 0);
}

/** 9:00 в день медали. Последний час — в точный момент. Прошедшее не ставим. */
export function medalFireAt(id: string, at: Date, now: Date): Date | null {
  if (id === 'last-hour') {
    return at.getTime() > now.getTime() ? at : null;
  }
  const morning = morningOf(at);
  if (morning.getTime() > now.getTime()) {
    return morning;
  }
  if (at.getTime() > now.getTime()) {
    return at;
  }
  return null;
}

/** Ближайшие медали. Остальные встанут в расписание, когда приложение снова откроют. */
export function medalNotificationRequests(
  enlistment: Date,
  demobilization: Date,
  now: Date,
): NotificationScheduleRequest[] {
  return listMedals(startOfDay(enlistment), startOfDay(demobilization), now)
    .flatMap((medal) => {
      const fireAt = medalFireAt(medal.id, medal.at, now);
      if (!fireAt) {
        return [];
      }
      return [
        {
          identifier: `${MEDAL_NOTIFICATION_PREFIX}${medal.id}`,
          content: {
            title: medal.title,
            body: medal.description,
            sound: true,
          },
          trigger: { date: fireAt, channelId: MEDAL_CHANNEL_ID },
        },
      ];
    })
    .slice(0, MEDAL_NOTIFICATION_LIMIT);
}
