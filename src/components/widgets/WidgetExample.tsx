import type { ReactNode } from 'react';

import { WidgetPreview } from '@/components/widgets/WidgetPreview';
import { ThemeProvider } from '@/theme';
import type { ActiveTimer } from '@/types/timer';
import type { WidgetDraft } from '@/types/widgets';
import type { ServiceProgress, TimeBreakdown } from '@/utils/timerCalculations';
import type { TimerUpcomingItem } from '@/utils/timerUpcoming';
import { draftSurfaces, isThemeColorChoice } from '@/utils/widgetDraft';
import {
  WIDGET_SAMPLE_FRAME_UPCOMING,
  WIDGET_SAMPLE_PASSED,
  WIDGET_SAMPLE_PROGRESS,
  WIDGET_SAMPLE_REMAINING,
  WIDGET_SAMPLE_TIMER,
} from '@/utils/widgetSample';

interface WidgetExampleProps {
  draft: WidgetDraft;
  maxWidth?: number;
  /** Каталог: фиксированный пример 100/365, без данных таймера пользователя. */
  catalogPreview?: boolean;
  corner?: ReactNode;
  activeTimer?: ActiveTimer | null;
  progress?: ServiceProgress | null;
  passedBreakdown?: TimeBreakdown | null;
  remainingBreakdown?: TimeBreakdown | null;
  upcomingItem?: TimerUpcomingItem | null;
  frameUpcoming?: TimerUpcomingItem | null;
  percentDecimalPlaces?: number;
}

/** Пример виджета. Цвет «как в теме» или выбранная палитра, без смены темы приложения. */
export function WidgetExample({
  draft,
  maxWidth,
  catalogPreview = false,
  corner,
  activeTimer = null,
  progress = null,
  passedBreakdown = null,
  remainingBreakdown = null,
  upcomingItem = null,
  frameUpcoming = null,
  percentDecimalPlaces,
}: WidgetExampleProps) {
  const surfaces = draftSurfaces(draft);
  const timer =
    typeof percentDecimalPlaces === 'number'
      ? { ...surfaces.timer, percentDecimalPlaces }
      : surfaces.timer;
  const resolvedTimer = catalogPreview ? activeTimer ?? WIDGET_SAMPLE_TIMER : activeTimer;
  const resolvedProgress = catalogPreview ? progress ?? WIDGET_SAMPLE_PROGRESS : progress;
  const resolvedPassed = catalogPreview ? passedBreakdown ?? WIDGET_SAMPLE_PASSED : passedBreakdown;
  const resolvedRemaining = catalogPreview
    ? remainingBreakdown ?? WIDGET_SAMPLE_REMAINING
    : remainingBreakdown;
  const catalogUpcoming =
    catalogPreview && draft.catalogId === 'holiday' ? WIDGET_SAMPLE_FRAME_UPCOMING : null;
  const catalogFrameUpcoming =
    catalogPreview && draft.catalogId === 'frame' && draft.frameShowHoliday
      ? WIDGET_SAMPLE_FRAME_UPCOMING
      : null;
  const resolvedUpcoming = upcomingItem ?? catalogUpcoming;
  const resolvedFrameUpcoming = frameUpcoming ?? catalogFrameUpcoming;

  const preview = (
    <WidgetPreview
      catalogId={draft.catalogId}
      family={surfaces.family}
      size={draft.size}
      centerDisplay={draft.centerDisplay}
      timer={timer}
      holiday={surfaces.holiday}
      stats={surfaces.stats}
      activeTimer={resolvedTimer}
      progress={resolvedProgress}
      passedBreakdown={resolvedPassed}
      remainingBreakdown={resolvedRemaining}
      upcomingItem={resolvedUpcoming}
      frameUpcoming={resolvedFrameUpcoming}
      maxWidth={maxWidth}
      corner={corner}
    />
  );

  if (!isThemeColorChoice(draft.colorChoice)) {
    return preview;
  }

  return (
    <ThemeProvider key={draft.colorChoice} initialThemeId={draft.colorChoice} statusBar={false}>
      {preview}
    </ThemeProvider>
  );
}
