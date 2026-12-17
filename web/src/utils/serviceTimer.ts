import { calculateServiceProgress } from '@/utils/timer/progress';
import {
  getCenterDisplayLabels,
  getCenterDisplayValues,
} from '@/utils/timer/centerDisplay';
import { getServiceStatCardPair } from '@/utils/timer/statCards';
import { getServiceTimeBreakdowns } from '@/utils/timer/time';
import type { ProgressBarMode, StatCardMode, TimerCenterDisplay } from '@/types/timer';

import { parseStoredDate } from '../storage/dates';

export function buildServiceTimerView(
  startIso: string,
  endIso: string,
  options: {
    centerDisplay?: TimerCenterDisplay;
    statCardMode?: StatCardMode;
    progressBarMode?: ProgressBarMode;
    kind?: 'service' | 'custom';
    now?: Date;
  } = {},
) {
  const enlistment = parseStoredDate(startIso);
  const demobilization = parseStoredDate(endIso);
  const now = options.now ?? new Date();
  const centerDisplay = options.centerDisplay ?? 'remaining';
  const statCardMode = options.statCardMode ?? 'days';
  const progressBarMode = options.progressBarMode ?? 'days';
  const kind = options.kind ?? 'service';

  const progress = calculateServiceProgress(enlistment, demobilization, now);
  const labels = getCenterDisplayLabels(kind);
  const center = getCenterDisplayValues(progressBarMode, progress, 2, centerDisplay, labels);
  const breakdowns = getServiceTimeBreakdowns(enlistment, demobilization, now);
  const stats = getServiceStatCardPair(
    progress,
    breakdowns.passed,
    breakdowns.remaining,
    statCardMode,
  );

  return {
    progress,
    center,
    stats,
    breakdowns,
  };
}