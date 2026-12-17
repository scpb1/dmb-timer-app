import { format, startOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toParcelDateKey(date: Date): string {
  return format(startOfDay(date), 'yyyy-MM-dd');
}

export function fromParcelDateKey(dateKey: string): Date {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) {
    return startOfDay(new Date(NaN));
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function isValidParcelDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_PATTERN.test(value)) {
    return false;
  }
  const parsed = fromParcelDateKey(value);
  return !Number.isNaN(parsed.getTime()) && toParcelDateKey(parsed) === value;
}

export function formatParcelDate(dateKey: string): string {
  if (!isValidParcelDateKey(dateKey)) {
    return dateKey;
  }
  return format(fromParcelDateKey(dateKey), 'd MMMM yyyy', { locale: ru });
}

export function formatParcelDateShort(dateKey: string): string {
  if (!isValidParcelDateKey(dateKey)) {
    return dateKey;
  }
  return format(fromParcelDateKey(dateKey), 'd MMM yyyy', { locale: ru });
}
