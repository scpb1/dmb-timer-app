import { useEffect } from 'react';
import { setHours, setMilliseconds, setMinutes, setSeconds, startOfDay } from 'date-fns';

import { listMedals } from '@/utils/serviceRituals';

import { parseStoredDate } from '../storage/dates';
import type { WebStorage } from '../storage/schema';

const LOOKAHEAD_MS = 36 * 60 * 60 * 1000;

function announceAt(id: string, at: Date): Date {
  if (id === 'last-hour') {
    return at;
  }
  return setMilliseconds(setSeconds(setMinutes(setHours(startOfDay(at), 9), 0), 0), 0);
}

function canNotify(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

function showNote(title: string, body: string, tag: string): void {
  try {
    new Notification(title, { body, tag });
  } catch {
    // браузер отклонил показ
  }
}

/** Пока вкладка открыта — таймер. После возвращения — медали, чьё время уже прошло. */
export function useMedalNotifications(
  storage: WebStorage,
  onCursor: (cursor: number) => void,
): void {
  const enabled = storage.medalNotificationsEnabled === true;
  const startIso = storage.enlistmentDate;
  const endIso = storage.demobilizationDate;
  const cursor = storage.medalNotifyCursor ?? null;

  useEffect(() => {
    if (!enabled || !canNotify() || !startIso || !endIso) {
      return;
    }

    const notes = () =>
      listMedals(parseStoredDate(startIso), parseStoredDate(endIso), new Date()).map((medal) => ({
        id: medal.id,
        title: medal.title,
        body: medal.description,
        at: announceAt(medal.id, medal.at).getTime(),
      }));

    const timers = notes()
      .map((note) => {
        const delay = note.at - Date.now();
        if (delay <= 0 || delay > LOOKAHEAD_MS) {
          return 0;
        }
        return window.setTimeout(() => {
          showNote(note.title, note.body, `medal:${note.id}`);
          onCursor(Date.now());
        }, delay);
      })
      .filter((id) => id !== 0);

    const catchUp = () => {
      if (document.visibilityState === 'hidden' || cursor == null) {
        return;
      }
      const now = Date.now();
      const missed = notes().filter((note) => note.at > cursor && note.at <= now);
      missed.slice(0, 3).forEach((note) => {
        showNote(note.title, note.body, `medal:${note.id}`);
      });
      if (missed.length > 0) {
        onCursor(now);
      }
    };

    catchUp();
    document.addEventListener('visibilitychange', catchUp);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      document.removeEventListener('visibilitychange', catchUp);
    };
  }, [cursor, enabled, endIso, onCursor, startIso]);
}
