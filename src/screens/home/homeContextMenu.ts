import type { ContextMenuAnchor, ContextMenuItem } from '@/components/common/ContextMenu';
import {
  STAT_CARD_MODE_LABELS,
  TIMER_TYPE_LABELS,
  TIMER_UPCOMING_PREVIEW_LABELS,
  defaultProgressBarModeForTimerType,
  getProgressBarModeOptions,
  normalizeProgressBarMode,
  type ProgressBarMode,
  type StatCardMode,
  type TimerSettings,
  type TimerType,
  type TimerUpcomingPreviewMode,
} from '@/types/timer';

export const TIMER_TYPE_ORDER: TimerType[] = ['circular', 'linear', 'frame', 'dotGrid', 'milestones'];
export const STAT_CARD_MODE_ORDER: StatCardMode[] = ['days', 'weeks', 'months'];
export const UPCOMING_PREVIEW_ORDER: TimerUpcomingPreviewMode[] = ['off', 'nearest', 'pinned'];

export type TimerContextMenuKind = 'timerType' | 'progress' | 'statCard' | 'upcoming' | 'pinned';

export interface HomeContextMenuModel {
  scrollable: boolean;
  items: ContextMenuItem[];
}

interface HomeMenuSettings {
  timerType: TimerType;
  progressBarMode: ProgressBarMode;
  statCardMode: StatCardMode;
  timerUpcomingPreview: TimerUpcomingPreviewMode;
  timerUpcomingPinnedRef: string | null;
}

interface PinOption {
  value: string;
  label: string;
}

function menuItems(
  values: readonly string[],
  labelFor: (value: string) => string,
  selected: (value: string) => boolean,
): ContextMenuItem[] {
  return values.map((value) => ({
    id: value,
    label: labelFor(value),
    selected: selected(value),
  }));
}

export function buildHomeContextMenu(
  kind: TimerContextMenuKind,
  settings: HomeMenuSettings,
  pinOptions: PinOption[],
): HomeContextMenuModel {
  if (kind === 'timerType') {
    return {
      scrollable: false,
      items: menuItems(
        TIMER_TYPE_ORDER,
        (value) => TIMER_TYPE_LABELS[value as TimerType],
        (value) => value === settings.timerType,
      ),
    };
  }
  if (kind === 'progress') {
    const options = getProgressBarModeOptions(settings.timerType);
    return {
      scrollable: false,
      items: options.map((option) => ({
        id: option.value,
        label: option.label,
        selected: option.value === settings.progressBarMode,
      })),
    };
  }
  if (kind === 'statCard') {
    return {
      scrollable: false,
      items: menuItems(
        STAT_CARD_MODE_ORDER,
        (value) => STAT_CARD_MODE_LABELS[value as StatCardMode],
        (value) => value === settings.statCardMode,
      ),
    };
  }
  if (kind === 'upcoming') {
    return {
      scrollable: false,
      items: menuItems(
        UPCOMING_PREVIEW_ORDER,
        (value) => TIMER_UPCOMING_PREVIEW_LABELS[value as TimerUpcomingPreviewMode],
        (value) => value === settings.timerUpcomingPreview,
      ),
    };
  }
  return {
    scrollable: true,
    items: pinOptions.map((option) => ({
      id: option.value,
      label: option.label,
      selected:
        settings.timerUpcomingPreview === 'pinned' &&
        option.value === settings.timerUpcomingPinnedRef,
    })),
  };
}

export type HomeContextMenuResult =
  | { type: 'close' }
  | { type: 'update'; patch: Partial<TimerSettings> }
  | { type: 'open-pinned'; patch: Partial<TimerSettings>; anchor: ContextMenuAnchor };

export function resolveHomeContextMenuSelection(
  kind: TimerContextMenuKind,
  id: string,
  anchor: ContextMenuAnchor,
  pinOptions: PinOption[],
  pinnedRef: string | null,
): HomeContextMenuResult {
  if (kind === 'timerType') {
    const timerType = id as TimerType;
    return {
      type: 'update',
      patch: {
        timerType,
        progressBarMode: normalizeProgressBarMode(
          timerType,
          defaultProgressBarModeForTimerType(timerType),
        ),
      },
    };
  }
  if (kind === 'progress') {
    return { type: 'update', patch: { progressBarMode: id as ProgressBarMode } };
  }
  if (kind === 'statCard') {
    return { type: 'update', patch: { statCardMode: id as StatCardMode } };
  }
  if (kind === 'upcoming') {
    if (id !== 'pinned') {
      return { type: 'update', patch: { timerUpcomingPreview: id as TimerUpcomingPreviewMode } };
    }
    if (pinOptions.length === 0) {
      return { type: 'close' };
    }
    return {
      type: 'open-pinned',
      anchor,
      patch: {
        timerUpcomingPreview: 'pinned',
        timerUpcomingPinnedRef: pinnedRef ?? pinOptions[0]?.value ?? null,
      },
    };
  }
  return {
    type: 'update',
    patch: { timerUpcomingPreview: 'pinned', timerUpcomingPinnedRef: id },
  };
}
