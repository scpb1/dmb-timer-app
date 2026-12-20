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

const TIMER_NAMES = new Set([
  'TimerCircular',
  'TimerFrame',
  'TimerLinear',
  'TimerDotGrid',
  'TimerDotGridSmall',
  'TimerDotGridTall',
]);

function emptyTimer(models: HomeWidgetModels): NativeTimerWidgetProps {
  return {
    kind: 'circular',
    width: models.stats.width,
    height: models.stats.height,
    primary: '',
    label: '',
    secondary: null,
    graphicSvg: '',
    background: models.stats.background,
    text: models.stats.text,
    muted: models.stats.muted,
    accent: models.stats.accent ?? models.stats.text,
    overlayFill: models.stats.overlayFill,
    overlayBorder: models.stats.overlayBorder,
    overlayMuted: models.stats.overlayMuted,
  };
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
  if (TIMER_NAMES.has(name) && models.timers[name]) {
    return <TimerWidget {...models.timers[name]} />;
  }
  return <TimerWidget {...emptyTimer(models)} />;
}
