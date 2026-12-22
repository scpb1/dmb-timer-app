import { DEFAULT_DIARY_TEXT_STYLE } from '@/types/diary';
import { isDiaryDateStamp, parseDateStamp, resolveDiaryDateStamp } from '@/utils/diary/blocks';
import { tryParseDiaryDocument } from '@/utils/diary/document';
import { decideDiaryPersist, shouldRefuseEmptyOverwrite } from '@/utils/diary/saveGuard';
import { createEmptyDocument } from '@/utils/diary/text';

jest.mock('expo-crypto', () => ({
  randomUUID: () => 'id-1',
}));

describe('даты дневника', () => {
  it('принимает календарную дату и отвергает мусор', () => {
    expect(isDiaryDateStamp('2026-12-20')).toBe(true);
    expect(isDiaryDateStamp('2026-13-01')).toBe(false);
    expect(isDiaryDateStamp('not-a-date')).toBe(false);
    expect(isDiaryDateStamp('')).toBe(false);
  });

  it('битую и будущую дату заменяет сегодняшней', () => {
    const today = resolveDiaryDateStamp(undefined);
    expect(resolveDiaryDateStamp('broken')).toBe(today);
    expect(resolveDiaryDateStamp('2099-01-01')).toBe(today);
    expect(Number.isNaN(parseDateStamp('broken').getTime())).toBe(false);
  });
});

describe('сохранение дневника', () => {
  it('не даёт пустым черновиком затереть живую страницу', () => {
    const empty = createEmptyDocument();
    const filled = {
      version: 1 as const,
      blocks: [
        {
          id: 'p1',
          type: 'paragraph' as const,
          spans: [{ id: 's1', text: 'живой текст', style: DEFAULT_DIARY_TEXT_STYLE }],
        },
      ],
    };

    expect(shouldRefuseEmptyOverwrite(empty, filled)).toBe(true);
    expect(shouldRefuseEmptyOverwrite(filled, empty)).toBe(false);
  });

  it('пустой startFresh не пишет поверх живого письма', () => {
    const empty = createEmptyDocument();
    const filled = {
      version: 1 as const,
      blocks: [
        {
          id: 'p1',
          type: 'paragraph' as const,
          spans: [{ id: 's1', text: 'старое письмо', style: DEFAULT_DIARY_TEXT_STYLE }],
        },
      ],
    };

    expect(
      decideDiaryPersist({
        next: empty,
        existing: filled,
        startFresh: true,
        exitEditing: true,
        dirty: true,
      }),
    ).toBe('skip');
    expect(
      decideDiaryPersist({
        next: empty,
        existing: filled,
        startFresh: false,
        exitEditing: true,
        dirty: true,
      }),
    ).toBe('confirm-clear');
    expect(
      decideDiaryPersist({
        next: filled,
        existing: empty,
        startFresh: true,
        exitEditing: false,
        dirty: true,
      }),
    ).toBe('save');
  });

  it('битый JSON и чужая версия не считаются пустой страницей', () => {
    expect(tryParseDiaryDocument('{')).toBeNull();
    expect(tryParseDiaryDocument(JSON.stringify({ version: 2, blocks: [] }))).toBeNull();
    expect(tryParseDiaryDocument('')).not.toBeNull();
  });
});
