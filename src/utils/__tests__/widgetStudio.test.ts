import { getColorTheme } from '@/theme/themes';
import { PREDEFINED_HOLIDAY_IDS } from '@/types/holidays';
import { DEFAULT_WIDGET_STUDIO } from '@/types/widgets';
import {
  defaultDraft,
  homeWidgetName,
  inferWidgetPreviewSize,
  widgetSizeChoices,
} from '@/utils/widgetDraft';
import {
  nativeThemeColors,
  parseWidgetStudioSettings,
  previewFrameSize,
  resolveWidgetHoliday,
} from '@/utils/widgetStudio';

function widgetHex(value: string): string {
  return value.startsWith('#') ? value.slice(0, 7) : value;
}

describe('widgetStudio', () => {
  it('подставляет значения по умолчанию для пустого хранилища', () => {
    const settings = parseWidgetStudioSettings(null);
    expect(settings.timer.kind).toBe('circular');
    expect(settings.timer.cellShape).toBe('heart');
    expect(settings.holiday.mode).toBe('nearest');
    expect(settings.stats.mode).toBe('days');
    expect(settings.family).toBe(DEFAULT_WIDGET_STUDIO.family);
  });

  it('не берёт ленту событий как тип таймера', () => {
    const settings = parseWidgetStudioSettings(
      JSON.stringify({
        timer: { kind: 'milestones', progressBarMode: 'days' },
      }),
    );
    expect(settings.timer.kind).toBe('circular');
  });

  it('выбирает ближайший и закреплённый праздник', () => {
    const holidays = [
      {
        id: PREDEFINED_HOLIDAY_IDS.NEW_YEAR,
        name: 'Новый год',
        month: 1,
        day: 1,
        date: new Date(2026, 0, 1),
        isCustom: false,
        isPast: false,
      },
      {
        id: 'birthday',
        name: 'День рождения',
        month: 5,
        day: 12,
        date: new Date(2026, 4, 12),
        isCustom: true,
        isPast: false,
      },
    ];

    const nearest = resolveWidgetHoliday(
      holidays,
      { ...DEFAULT_WIDGET_STUDIO.holiday, mode: 'nearest' },
      new Date(2025, 11, 20),
    );
    expect(nearest?.name).toBe('Новый год');

    const pinned = resolveWidgetHoliday(
      holidays,
      {
        ...DEFAULT_WIDGET_STUDIO.holiday,
        mode: 'pinned',
        pinnedHolidayId: 'birthday',
      },
      new Date(2025, 11, 20),
    );
    expect(pinned?.name).toBe('День рождения');
  });

  it('берёт цвета текущей темы приложения', () => {
    const linenTheme = getColorTheme('linen');
    const linen = nativeThemeColors('linen');
    expect(linen.background).toBe(widgetHex(linenTheme.colors.background.start));
    expect(linen.accent).toBe(widgetHex(linenTheme.colors.text.accent));
    expect(linen.overlayFill).toBe(linenTheme.colors.overlay.fill);
    const graphiteTheme = getColorTheme('graphite');
    const graphite = nativeThemeColors('graphite');
    expect(graphite.background).toBe(widgetHex(graphiteTheme.colors.background.start));
    expect(graphite.muted).toBe(graphiteTheme.colors.text.secondary);
  });

  it('оставляет список виджетов пустым, если своих ещё нет', () => {
    const settings = parseWidgetStudioSettings(JSON.stringify({ family: 'holiday' }));
    expect(settings.savedWidgets).toEqual([]);
    expect(settings.pinned).toEqual({});
    expect(settings.flexibleDotGrid).toBe(false);
    expect(settings.previewSize).toBe('small');
  });

  it('запоминает сохранённый виджет и поставленный на стол', () => {
    const draft = {
      ...defaultDraft('dotGrid', true),
      size: 'tall' as const,
      colorChoice: 'linen' as const,
    };
    const settings = parseWidgetStudioSettings(
      JSON.stringify({
        flexibleDotGrid: true,
        savedWidgets: [{ ...draft, id: 'saved-1', name: 'Сетка дней', savedAt: 10 }],
        pinned: { [homeWidgetName('dotGrid')]: draft },
      }),
    );
    expect(settings.flexibleDotGrid).toBe(true);
    expect(settings.savedWidgets[0]?.size).toBe('tall');
    expect(settings.savedWidgets[0]?.colorChoice).toBe('linen');
    expect(settings.pinned.TimerDotGrid?.catalogId).toBe('dotGrid');
  });

  it('даёт размеры по флажку и полоску 4×1', () => {
    expect(widgetSizeChoices('circular', true)).toEqual(['small']);
    expect(widgetSizeChoices('linear', false)).toEqual(['strip']);
    expect(widgetSizeChoices('holiday', false)).toEqual(['small', 'strip']);
    expect(widgetSizeChoices('dotGrid', false)).toEqual(['wide']);
    expect(widgetSizeChoices('dotGrid', true)).toEqual(['small', 'wide', 'tall']);
    expect(widgetSizeChoices('stats', true)).toEqual(['wide', 'tall']);
    expect(previewFrameSize('strip')).toEqual({ width: 320, height: 73 });
    expect(defaultDraft('frame').size).toBe('small');
  });

  it('по dp плитки выбирает раскладку small/strip/wide/tall', () => {
    expect(inferWidgetPreviewSize(110, 110)).toBe('small');
    expect(inferWidgetPreviewSize(250, 40)).toBe('strip');
    expect(inferWidgetPreviewSize(250, 80)).toBe('strip');
    expect(inferWidgetPreviewSize(250, 110)).toBe('wide');
    expect(inferWidgetPreviewSize(110, 250)).toBe('tall');
  });
});
