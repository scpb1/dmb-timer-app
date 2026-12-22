import { DEFAULT_DIARY_TEXT_STYLE, type DiaryEntry, type DiaryListItem } from '@/types/diary';
import {
  addDiaryTag,
  compareDiaryLettersForBook,
  countSealedLetters,
  diaryEntriesNeedRebuild,
  extractDiaryTagsFromDocument,
  extractDiaryTagsFromText,
  filterPersonalFeed,
  letterOpenState,
  mergeDiaryListPreviews,
  normalizeDiaryTag,
  parseDiaryMoodsJson,
  parseDiaryTagsJson,
} from '@/utils/diaryMeta';

function entry(partial: Partial<DiaryEntry> & Pick<DiaryEntry, 'id' | 'kind' | 'entryDate'>): DiaryEntry {
  return {
    themeId: undefined,
    document: { version: 1, blocks: [] },
    tags: [],
    moods: [],
    sealed: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('diaryMeta', () => {
  it('нормализует тег: срезает # и пустые', () => {
    expect(normalizeDiaryTag('  #Служба  ')).toBe('Служба');
    expect(normalizeDiaryTag('###ожидание')).toBe('ожидание');
    expect(normalizeDiaryTag('   ')).toBeNull();
    expect(normalizeDiaryTag('#')).toBeNull();
  });

  it('не добавляет дубликат тега без учёта регистра', () => {
    expect(addDiaryTag(['Служба'], 'служба')).toEqual(['Служба']);
    expect(addDiaryTag(['дом'], 'двор')).toEqual(['дом', 'двор']);
  });

  it('достаёт #теги из текста записи', () => {
    expect(extractDiaryTagsFromText('Сегодня #служба и #ожидание. Ещё раз #служба')).toEqual([
      'служба',
      'ожидание',
    ]);
    expect(extractDiaryTagsFromText('#дом, #двор!')).toEqual(['дом', 'двор']);
    expect(extractDiaryTagsFromText('без тегов и просто решётка #')).toEqual([]);
    expect(
      extractDiaryTagsFromDocument({
        version: 1,
        blocks: [
          {
            id: 'p1',
            type: 'paragraph',
            spans: [{ id: 's1', text: 'Пишу #дом и дальше', style: DEFAULT_DIARY_TEXT_STYLE }],
          },
        ],
      }),
    ).toEqual(['дом']);
  });

  it('парсит теги и настроения из JSON', () => {
    expect(parseDiaryTagsJson('["#дом","двор","дом"]')).toEqual(['дом', 'двор']);
    expect(parseDiaryTagsJson('not-json')).toEqual([]);
    expect(parseDiaryMoodsJson('["sad","sad","unknown","happy"]')).toEqual(['sad', 'happy']);
  });

  it('фильтрует ленту личного дневника по дате', () => {
    const entries = [
      entry({ id: '1', kind: 'personal', entryDate: '2026-01-02' }),
      entry({ id: '2', kind: 'personal', entryDate: '2026-01-01' }),
      entry({ id: '3', kind: 'letter', entryDate: '2026-01-02' }),
    ];
    expect(filterPersonalFeed(entries, null).map((item) => item.id)).toEqual(['1', '2']);
    expect(filterPersonalFeed(entries, '2026-01-01').map((item) => item.id)).toEqual(['2']);
  });

  it('в книге письма одного дня идут по времени записи', () => {
    const later = { entryDate: '2026-01-01', updatedAt: '2026-01-01T12:00:00.000Z' };
    const earlier = { entryDate: '2026-01-01', updatedAt: '2026-01-01T09:00:00.000Z' };
    const nextDay = { entryDate: '2026-01-02', updatedAt: '2026-01-01T08:00:00.000Z' };
    expect([later, nextDay, earlier].sort(compareDiaryLettersForBook)).toEqual([earlier, later, nextDay]);
  });

  it('оставляет уже показанное превью, пока строка ещё не готова', () => {
    const current: DiaryListItem[] = [
      {
        id: '1',
        kind: 'personal',
        entryDate: '2026-01-01',
        preview: 'уже на экране',
        previewReady: true,
        tags: [],
        moods: [],
        sealed: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const incoming: DiaryListItem[] = [
      {
        ...current[0],
        preview: '',
        previewReady: false,
      },
    ];
    expect(mergeDiaryListPreviews(current, incoming)[0]?.preview).toBe('уже на экране');
    expect(mergeDiaryListPreviews([], incoming)).toBe(incoming);
    expect(
      mergeDiaryListPreviews(current, [{ ...incoming[0], preview: '', previewReady: true }])[0]?.preview,
    ).toBe('');
  });

  it('считает только запечатанные письма', () => {
    expect(
      countSealedLetters([
        entry({ id: '1', kind: 'letter', entryDate: '2026-01-01', sealed: true }),
        entry({ id: '2', kind: 'letter', entryDate: '2026-01-02', sealed: false }),
        entry({ id: '3', kind: 'personal', entryDate: '2026-01-01', sealed: true }),
      ]),
    ).toBe(1);
  });

  it('запечатанное письмо открывается только после дембеля', () => {
    expect(letterOpenState(false, false)).toBe('draft');
    expect(letterOpenState(true, false)).toBe('locked');
    expect(letterOpenState(true, true)).toBe('readable');
  });

  it('пересобирает таблицу без новых колонок или со старым UNIQUE', () => {
    expect(
      diaryEntriesNeedRebuild({
        columns: ['id', 'kind', 'entry_date', 'content_json', 'updated_at'],
        indexes: [{ name: 'sqlite_autoindex_diary_entries_1', unique: true, partial: false, origin: 'pk' }],
      }),
    ).toBe(true);

    expect(
      diaryEntriesNeedRebuild({
        columns: ['id', 'kind', 'entry_date', 'tags_json', 'moods_json', 'sealed'],
        indexes: [{ name: 'sqlite_autoindex_diary_entries_2', unique: true, partial: false, origin: 'u' }],
      }),
    ).toBe(true);

    expect(
      diaryEntriesNeedRebuild({
        columns: ['id', 'kind', 'entry_date', 'tags_json', 'moods_json', 'sealed'],
        indexes: [{ name: 'sqlite_autoindex_diary_entries_1', unique: true, partial: false, origin: 'pk' }],
      }),
    ).toBe(false);

    expect(
      diaryEntriesNeedRebuild({
        columns: ['id', 'kind', 'entry_date', 'tags_json', 'moods_json', 'sealed'],
        indexes: [
          { name: 'sqlite_autoindex_diary_entries_1', unique: true, partial: false, origin: 'pk' },
          { name: 'diary_entries_personal_date', unique: true, partial: true, origin: 'c' },
        ],
      }),
    ).toBe(false);
  });
});
