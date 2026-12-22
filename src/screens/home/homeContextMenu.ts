import type { ContextMenuAnchor, ContextMenuItem } from '@/components/common/ContextMenu';
import { FEATURES } from '@/constants';
import {
  DOT_GRID_CELL_SHAPE_OPTIONS,
  MILESTONES_LAYOUT_LABELS,
  STAT_CARD_MODE_LABELS,
  TIMER_TYPE_LABELS,
  TIMER_UPCOMING_PREVIEW_LABELS,
  defaultProgressBarModeForTimerType,
  getProgressBarModeOptions,
  normalizeProgressBarMode,
  type DotGridCellShape,
  type MilestonesLayout,
  type ProgressBarMode,
  type StatCardMode,
  type TimerSettings,
  type TimerType,
  type TimerUpcomingPreviewMode,
} from '@/types/timer';

export const TIMER_TYPE_ORDER: TimerType[] = ['circular', 'linear', 'frame', 'dotGrid', 'milestones'];
export const STAT_CARD_MODE_ORDER: StatCardMode[] = ['days', 'weeks', 'months'];
export const UPCOMING_PREVIEW_ORDER: TimerUpcomingPreviewMode[] = ['off', 'nearest', 'pinned'];

export type TimerContextMenuKind =
  | 'timerType'
  | 'progress'
  | 'statCard'
  | 'upcoming'
  | 'pinned'
  | 'dotGridShape'
  | 'milestonesLayout';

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
  dotGridCellShape: DotGridCellShape;
  milestonesLayout: MilestonesLayout;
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

function milestonesLayoutOptions(): { value: MilestonesLayout; label: string }[] {
  const options: { value: MilestonesLayout; label: string }[] = [
    { value: 'spine', label: MILESTONES_LAYOUT_LABELS.spine },
    { value: 'checklist', label: MILESTONES_LAYOUT_LABELS.checklist },
  ];
  if (FEATURES.milestonesChipsLayout) {
    options.push({ value: 'chips', label: MILESTONES_LAYOUT_LABELS.chips });
  }
  return options;
}

function visibleMilestonesLayout(layout: MilestonesLayout): MilestonesLayout {
  if (layout === 'chips' && !FEATURES.milestonesChipsLayout) {
    return 'spine';
  }
  return layout;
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
  if (kind === 'dotGridShape') {
    return {
      scrollable: false,
      items: DOT_GRID_CELL_SHAPE_OPTIONS.map((option) => ({
        id: option.value,
        mark: option.mark,
        label: option.label,
        selected: option.value === settings.dotGridCellShape,
      })),
    };
  }
  if (kind === 'milestonesLayout') {
    const selected = visibleMilestonesLayout(settings.milestonesLayout);
    return {
      scrollable: false,
      items: milestonesLayoutOptions().map((option) => ({
        id: option.value,
        label: option.label,
        selected: option.value === selected,
      })),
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
  | {
      type: 'open-menu';
      kind: TimerContextMenuKind;
      patch: Partial<TimerSettings>;
      anchor: ContextMenuAnchor;
    };

function timerTypePatch(timerType: TimerType, currentTimerType: TimerType): Partial<TimerSettings> {
  const patch: Partial<TimerSettings> = { timerType };
  const keepsCurrentProgress =
    timerType === currentTimerType && (timerType === 'dotGrid' || timerType === 'milestones');
  if (!keepsCurrentProgress) {
    patch.progressBarMode = normalizeProgressBarMode(
      timerType,
      defaultProgressBarModeForTimerType(timerType),
    );
  }
  return patch;
}

export function resolveHomeContextMenuSelection(
  kind: TimerContextMenuKind,
  id: string,
  anchor: ContextMenuAnchor,
  pinOptions: PinOption[],
  pinnedRef: string | null,
  currentTimerType: TimerType,
): HomeContextMenuResult {
  if (kind === 'timerType') {
    const timerType = id as TimerType;
    const patch = timerTypePatch(timerType, currentTimerType);
    if (timerType === 'dotGrid') {
      return { type: 'open-menu', kind: 'dotGridShape', patch, anchor };
    }
    if (timerType === 'milestones') {
      return { type: 'open-menu', kind: 'milestonesLayout', patch, anchor };
    }
    return { type: 'update', patch };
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
      type: 'open-menu',
      kind: 'pinned',
      anchor,
      patch: {
        timerUpcomingPreview: 'pinned',
        timerUpcomingPinnedRef: pinnedRef ?? pinOptions[0]?.value ?? null,
      },
    };
  }
  if (kind === 'dotGridShape') {
    return { type: 'update', patch: { dotGridCellShape: id as DotGridCellShape } };
  }
  if (kind === 'milestonesLayout') {
    return { type: 'update', patch: { milestonesLayout: id as MilestonesLayout } };
  }
  return {
    type: 'update',
    patch: { timerUpcomingPreview: 'pinned', timerUpcomingPinnedRef: id },
  };
}
