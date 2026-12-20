import type { ReactElement } from 'react';

import type { NativeHolidayWidgetProps } from '@/widgets/HolidayWidget';
import { HolidayWidget } from '@/widgets/HolidayWidget';
import type { NativeStatsWidgetProps } from '@/widgets/StatsWidget';
import { StatsWidget } from '@/widgets/StatsWidget';
import type { NativeTimerWidgetProps } from '@/widgets/TimerWidget';
import { TimerWidget } from '@/widgets/TimerWidget';

export interface HomeWidgetModels {
  timers: Record<string, NativeTimerWidgetProps>;
  holiday: NativeHolidayWidgetProps;
  stats: NativeStatsWidgetProps;
  statsSolo: NativeStatsWidgetProps;
}

export function homeWidgetElement(name: string, models: HomeWidgetModels): ReactElement {
  if (name === 'HolidayWidget' || name === 'HolidayWidgetStrip') {
    return <HolidayWidget {...models.holiday} />;
  }
  if (name === 'StatsWidget' || name === 'StatsWidgetTall') {
    return <StatsWidget {...models.stats} />;
  }
  if (name === 'StatsSoloWidget') {
    return <StatsWidget {...models.statsSolo} />;
  }
  return <TimerWidget {...(models.timers[name] ?? models.timers.TimerCircular)} />;
}
