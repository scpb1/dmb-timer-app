import type { ContextMenuAnchor } from '@/components/common/ContextMenu';
import {
  buildHomeContextMenu,
  resolveHomeContextMenuSelection,
  type TimerContextMenuKind,
} from '@/screens/home/homeContextMenu';
import { DEFAULT_TIMER_SETTINGS } from '@/types/timer';

const anchor: ContextMenuAnchor = { x: 10, y: 20 };

const settings = {
  timerType: DEFAULT_TIMER_SETTINGS.timerType,
  progressBarMode: DEFAULT_TIMER_SETTINGS.progressBarMode,
  statCardMode: DEFAULT_TIMER_SETTINGS.statCardMode,
  timerUpcomingPreview: DEFAULT_TIMER_SETTINGS.timerUpcomingPreview,
  timerUpcomingPinnedRef: DEFAULT_TIMER_SETTINGS.timerUpcomingPinnedRef,
  dotGridCellShape: DEFAULT_TIMER_SETTINGS.dotGridCellShape,
  milestonesLayout: DEFAULT_TIMER_SETTINGS.milestonesLayout,
};

function select(kind: TimerContextMenuKind, id: string, current = settings.timerType) {
  return resolveHomeContextMenuSelection(kind, id, anchor, [], null, current);
}

describe('home timer type submenu', () => {
  it('открывает форму ячеек после выбора сетки дней', () => {
    const result = select('timerType', 'dotGrid', 'circular');
    expect(result).toEqual({
      type: 'open-menu',
      kind: 'dotGridShape',
      anchor,
      patch: { timerType: 'dotGrid', progressBarMode: 'days' },
    });

    const menu = buildHomeContextMenu(
      'dotGridShape',
      { ...settings, timerType: 'dotGrid', dotGridCellShape: 'star' },
      [],
    );
    expect(menu.items.map((item) => item.id)).toEqual(['circle', 'heart', 'star']);
    expect(menu.items.map((item) => item.mark)).toEqual(['●', '♥', '★']);
    expect(menu.items.map((item) => item.label)).toEqual(['Кружки', 'Сердечки', 'Звёздочки']);
    expect(menu.items.find((item) => item.selected)?.id).toBe('star');
    expect(select('dotGridShape', 'heart')).toEqual({
      type: 'update',
      patch: { dotGridCellShape: 'heart' },
    });
  });

  it('не сбрасывает тип сетки, если сетка уже выбрана', () => {
    const result = select('timerType', 'dotGrid', 'dotGrid');
    expect(result).toMatchObject({
      type: 'open-menu',
      kind: 'dotGridShape',
      patch: { timerType: 'dotGrid' },
    });
    if (result.type === 'open-menu') {
      expect(result.patch.progressBarMode).toBeUndefined();
    }
  });

  it('открывает вид ленты после выбора оси событий', () => {
    const result = select('timerType', 'milestones', 'circular');
    expect(result).toEqual({
      type: 'open-menu',
      kind: 'milestonesLayout',
      anchor,
      patch: { timerType: 'milestones', progressBarMode: 'percent' },
    });

    const menu = buildHomeContextMenu(
      'milestonesLayout',
      { ...settings, timerType: 'milestones', milestonesLayout: 'checklist' },
      [],
    );
    expect(menu.items.map((item) => item.label)).toEqual(['Ось', 'Чеклист']);
    expect(menu.items.find((item) => item.selected)?.id).toBe('checklist');
    expect(select('milestonesLayout', 'spine')).toEqual({
      type: 'update',
      patch: { milestonesLayout: 'spine' },
    });
  });

  it('круговой таймер по-прежнему закрывает меню сразу', () => {
    expect(select('timerType', 'circular', 'linear')).toEqual({
      type: 'update',
      patch: { timerType: 'circular', progressBarMode: 'days' },
    });
  });
});
