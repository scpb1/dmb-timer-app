import { addDays } from 'date-fns';

import { PREDEFINED_HOLIDAY_IDS, type DisplayHoliday } from '@/types/holidays';
import type { ActiveTimer } from '@/types/timer';
import type { TimerUpcomingItem } from '@/utils/timerUpcoming';
import {
  calculateServiceProgress,
  getServiceTimeBreakdowns,
  type ServiceProgress,
  type TimeBreakdown,
} from '@/utils/timerCalculations';

/** Фиксированные даты: 100 дней осталось из 365, пример в каталоге не зависит от сегодня. */
const SAMPLE_START = new Date(2025, 5, 1);
const SAMPLE_END = new Date(2026, 5, 1);
const SAMPLE_NOW = addDays(SAMPLE_START, 265);

export const WIDGET_SAMPLE_TIMER: ActiveTimer = {
  id: 'widget-sample',
  name: 'Служба',
  startDate: SAMPLE_START,
  endDate: SAMPLE_END,
  kind: 'service',
};

export const WIDGET_SAMPLE_PROGRESS: ServiceProgress = calculateServiceProgress(
  SAMPLE_START,
  SAMPLE_END,
  SAMPLE_NOW,
);

const breakdowns = getServiceTimeBreakdowns(SAMPLE_START, SAMPLE_END, SAMPLE_NOW);

export const WIDGET_SAMPLE_PASSED: TimeBreakdown = breakdowns.passed;
export const WIDGET_SAMPLE_REMAINING: TimeBreakdown = breakdowns.remaining;

export const WIDGET_SAMPLE_HOLIDAY: DisplayHoliday = {
  id: PREDEFINED_HOLIDAY_IDS.NEW_YEAR,
  name: 'Новый год',
  month: 1,
  day: 1,
  date: new Date(2027, 0, 1),
  icon: 'pine-tree',
  isCustom: false,
  isPast: false,
};

export const WIDGET_SAMPLE_FRAME_UPCOMING: TimerUpcomingItem = {
  kind: 'holiday',
  holiday: WIDGET_SAMPLE_HOLIDAY,
};
