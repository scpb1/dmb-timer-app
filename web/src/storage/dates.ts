import { addDays, differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseStoredDate(iso: string): Date {
  return startOfDay(parseISO(iso));
}

export function demobilizationFromPreset(enlistment: Date, days: number): Date {
  return addDays(startOfDay(enlistment), days);
}

/** Не сохраняем пустые даты и дембель раньше призыва. */
export function canSaveServiceDates(
  enlistment: Date | null,
  demobilization: Date | null,
): enlistment is Date & { demobilization?: never } {
  if (!enlistment || !demobilization) {
    return false;
  }
  const start = startOfDay(enlistment);
  const end = startOfDay(demobilization);
  return differenceInCalendarDays(end, start) >= 0;
}

export type ValidServiceDates = {
  enlistment: Date;
  demobilization: Date;
};

export function asValidServiceDates(
  enlistment: Date | null,
  demobilization: Date | null,
): ValidServiceDates | null {
  if (!enlistment || !demobilization) {
    return null;
  }
  const start = startOfDay(enlistment);
  const end = startOfDay(demobilization);
  if (differenceInCalendarDays(end, start) < 0) {
    return null;
  }
  return { enlistment: start, demobilization: end };
}