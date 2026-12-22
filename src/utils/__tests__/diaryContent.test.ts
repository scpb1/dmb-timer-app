import { DEFAULT_DIARY_TEXT_STYLE, type DiaryBlock, type DiaryDocument, type DiaryTextSpan } from '@/types/diary';
import {
  diaryEntryCountLabel,
  diaryListPreview,
  documentHasImages,
  documentPreviewText,
  flattenSpans,
  isDocumentBlank,
  numberedListIndex,
  paragraphListMarker,
  parseDiaryDocument,
  toggleParagraphList,
} from '@/utils/diaryContent';

jest.mock('expo-crypto', () => {
  let next = 0;
  return {
    randomUUID: () => {
      next += 1;
      return `id-${next}`;
    },
  };
});

describe('parseDiaryDocument', () => {
  it('кривой JSON и пустая строка становятся пустым документом', () => {
    expect(parseDiaryDocument('{').blocks).toHaveLength(1);
    expect(parseDiaryDocument('null').blocks[0]?.type).toBe('paragraph');
    expect(parseDiaryDocument('').blocks).toHaveLength(1);
    expect(parseDiaryDocument(undefined).version).toBe(1);
    expect(isDocumentBlank(parseDiaryDocument('{'))).toBe(true);
  });

  it('заменяет абзац без spans пустым абзацем и не падает', () => {
    const raw = JSON.stringify({
      version: 1,
      blocks: [{ id: 'p1', type: 'paragraph' }],
    });

    const document = parseDiaryDocument(raw);
    expect(document.blocks).toHaveLength(1);
    expect(document.blocks[0]?.type).toBe('paragraph');
    if (document.blocks[0]?.type === 'paragraph') {
      expect(Array.isArray(document.blocks[0].spans)).toBe(true);
      expect(document.blocks[0].spans.length).toBeGreaterThan(0);
    }
    expect(isDocumentBlank(document)).toBe(true);
  });

  it('оставляет валидные спаны и отбрасывает картинку без uri или aspectRatio', () => {
    const raw = JSON.stringify({
      version: 1,
      blocks: [
        {
          id: 'p1',
          type: 'paragraph',
          spans: [{ id: 's1', text: 'привет', style: { fontId: 'system', fontSize: 18, color: '#111', italic: false, underline: false } }],
        },
        { id: 'img-bad', type: 'image', uri: 'file://photo.jpg' },
        { id: 'img-ok', type: 'image', uri: 'file://ok.jpg', aspectRatio: 1.5, widthRatio: 0.5 },
      ],
    });

    const document = parseDiaryDocument(raw);
    expect(document.blocks.map((block) => block.id)).toEqual(['p1', 'img-ok']);
    expect(isDocumentBlank(document)).toBe(false);
    const paragraph = document.blocks[0];
    if (paragraph?.type === 'paragraph') {
      expect(paragraph.spans[0]?.style.fontId).toBe('taylor-sans');
      expect(paragraph.spans[0]?.style.highlight).toBeNull();
    }
  });

  it('переводит старый system+bold в Taylor Sans Bold и сохраняет маркер со списком', () => {
    const raw = JSON.stringify({
      version: 1,
      blocks: [
        {
          id: 'p1',
          type: 'paragraph',
          list: 'bullet',
          spans: [
            {
              id: 's1',
              text: 'пункт',
              style: {
                fontId: 'system',
                fontSize: 18,
                color: '#3E3630',
                bold: true,
                italic: false,
                underline: false,
                highlight: '#FFE566',
              },
            },
          ],
        },
      ],
    });

    const document = parseDiaryDocument(raw);
    const paragraph = document.blocks[0];
    expect(paragraph?.type).toBe('paragraph');
    if (paragraph?.type === 'paragraph') {
      expect(paragraph.list).toBe('bullet');
      expect(paragraph.spans[0]?.style.fontId).toBe('taylor-sans-bold');
      expect(paragraph.spans[0]?.style.highlight).toBe('#FFE566');
    }
  });

  it('flattenSpans и isDocumentBlank переживают отсутствие массива', () => {
    expect(flattenSpans(undefined)).toBe('');
    expect(
      isDocumentBlank({
        version: 1,
        blocks: [{ id: 'p', type: 'paragraph' } as DiaryBlock],
      }),
    ).toBe(true);
    expect(flattenSpans([{ text: 'a' } as DiaryTextSpan, null as unknown as DiaryTextSpan])).toBe('a');
  });
});

describe('documentPreviewText', () => {
  it('склеивает абзацы и игнорирует пустые и картинки', () => {
    const document: DiaryDocument = {
      version: 1,
      blocks: [
        {
          id: 'p1',
          type: 'paragraph',
          spans: [
            {
              id: 's1',
              text: '  привет  ',
              style: {
                fontId: 'taylor-sans',
                fontSize: 18,
                color: '#111',
                italic: false,
                underline: false,
                highlight: null,
              },
            },
          ],
        },
        { id: 'img', type: 'image', uri: 'file://ok.jpg', aspectRatio: 1, widthRatio: 0.5 },
        {
          id: 'p2',
          type: 'paragraph',
          spans: [
            {
              id: 's2',
              text: 'мир',
              style: {
                fontId: 'taylor-sans',
                fontSize: 18,
                color: '#111',
                italic: false,
                underline: false,
                highlight: null,
              },
            },
          ],
        },
      ],
    };

    expect(documentPreviewText(document)).toBe('привет мир');
    expect(diaryListPreview(document)).toBe('привет мир');
    const longPreview = diaryListPreview({
      version: 1,
      blocks: [
        {
          id: 'p',
          type: 'paragraph',
          spans: [{ id: 's', text: 'а'.repeat(400), style: DEFAULT_DIARY_TEXT_STYLE }],
        },
      ],
    });
    expect(longPreview.endsWith('…')).toBe(true);
    expect(longPreview.length).toBeLessThanOrEqual(161);
    expect(documentHasImages(document)).toBe(true);
    expect(documentPreviewText(null)).toBe('');
    expect(documentHasImages(undefined)).toBe(false);
  });
});

describe('paragraph lists', () => {
  const paragraph = (id: string, list?: 'bullet' | 'numbered'): DiaryBlock => ({
    id,
    type: 'paragraph',
    spans: [{ id: `${id}-s`, text: id, style: DEFAULT_DIARY_TEXT_STYLE }],
    ...(list ? { list } : {}),
  });

  it('вешает маркированный список на абзац и снимает вторым нажатием', () => {
    const once = toggleParagraphList([paragraph('p1')], 'p1', 'bullet');
    expect(once[0]).toMatchObject({ id: 'p1', list: 'bullet' });
    const twice = toggleParagraphList(once, 'p1', 'bullet');
    expect(twice[0]).toEqual(expect.objectContaining({ id: 'p1', type: 'paragraph' }));
    expect((twice[0] as { list?: string }).list).toBeUndefined();
  });

  it('меняет маркированный на нумерованный и считает соседние пункты', () => {
    const blocks: DiaryBlock[] = [
      paragraph('p1', 'numbered'),
      paragraph('p2', 'numbered'),
      { id: 'img', type: 'image', uri: 'file://ok.jpg', aspectRatio: 1, widthRatio: 0.5 },
      paragraph('p3', 'numbered'),
    ];
    expect(numberedListIndex(blocks, 0)).toBe(1);
    expect(numberedListIndex(blocks, 1)).toBe(2);
    expect(numberedListIndex(blocks, 3)).toBe(1);
    expect(paragraphListMarker(blocks, 0)).toBe('1.');
    expect(paragraphListMarker(toggleParagraphList(blocks, 'p1', 'bullet'), 0)).toBe('•');
  });
});

describe('diaryEntryCountLabel', () => {
  const enlistment = new Date(2026, 0, 1);
  const demob = new Date(2026, 11, 31);

  it('в службе пишет ддд по календарю и по таймеру', () => {
    expect(diaryEntryCountLabel('2026-06-14', demob, enlistment, 'calendar')).toBe('200 ддд');
    expect(diaryEntryCountLabel('2026-06-14', demob, enlistment, 'timer')).toBe('199 ддд');
    expect(diaryEntryCountLabel('2026-12-30', demob, enlistment, 'calendar')).toBe('1 ддд');
    expect(diaryEntryCountLabel('2026-12-30', demob, enlistment, 'timer')).toBe('0 ддд');
  });

  it('в день дембеля пишет дембель, после него дпд, до призыва ддп', () => {
    expect(diaryEntryCountLabel('2026-12-31', demob, enlistment, 'calendar')).toBe('дембель');
    expect(diaryEntryCountLabel('2026-12-31', demob, enlistment, 'timer')).toBe('дембель');
    expect(diaryEntryCountLabel('2027-01-01', demob, enlistment)).toBe('1 дпд');
    expect(diaryEntryCountLabel('2027-01-03', demob, enlistment, 'timer')).toBe('3 дпд');
    expect(diaryEntryCountLabel('2025-12-20', demob, enlistment)).toBe('12 ддп');
    expect(diaryEntryCountLabel('2026-01-01', demob, enlistment, 'calendar')).toBe('364 ддд');
  });

  it('пересчитывает подпись, если сдвинуть призыв или дембель', () => {
    expect(diaryEntryCountLabel('2026-06-14', new Date(2026, 11, 1), enlistment)).toBe('170 ддд');
    expect(diaryEntryCountLabel('2026-06-14', demob, new Date(2026, 6, 1))).toBe('17 ддп');
  });

  it('без дембеля подписи нет, без призыва дни до дембеля остаются ддд', () => {
    expect(diaryEntryCountLabel('2026-06-14', null, enlistment)).toBeNull();
    expect(diaryEntryCountLabel('не-дата', demob, enlistment)).toBeNull();
    expect(diaryEntryCountLabel('2025-12-01', demob)).toBe('395 ддд');
  });
});
