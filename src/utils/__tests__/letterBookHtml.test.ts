import { DEFAULT_DIARY_TEXT_STYLE } from '@/types/diary';
import { buildLetterBookHtml, formatLetterDate } from '@/utils/letterBookHtml';
import type { LetterBookPayload } from '@/utils/letterBookHtml';

jest.mock('@/services/database', () => ({
  getConfig: jest.fn(),
  setConfig: jest.fn(),
  countDiaryEntriesByKind: jest.fn(),
}));

const payload: LetterBookPayload = {
  userName: 'Анна',
  partnerName: 'Иван',
  includePhotos: false,
  images: {},
  summary: {
    userName: 'Анна',
    partnerName: 'Иван',
    totalDays: 365,
    dateRangeLabel: '1 января 2025 — 1 января 2026',
    enlistmentLabel: '1 января 2025',
    demobilizationLabel: '1 января 2026',
    callStats: [],
    meetingStats: [],
    diaryStats: [],
    timerVisitCount: 0,
  },
  letters: [
    {
      date: '2025-06-15',
      dateLabel: '15 июня 2025',
      weekdayLabel: 'Воскресенье',
      monthKey: '2025-06',
      monthLabel: 'Июнь 2025',
      themeTitle: 'Тема <script>alert(1)</script>',
      document: {
        version: 1,
        blocks: [
          {
            id: 'p1',
            type: 'paragraph',
            spans: [
              {
                id: 's1',
                text: 'Привет, <мир>',
                style: DEFAULT_DIARY_TEXT_STYLE,
              },
            ],
          },
        ],
      },
    },
  ],
};

describe('letterBookHtml', () => {
  it('подписывает письмо по-русски', () => {
    expect(formatLetterDate('2025-06-15')).toEqual({
      dateLabel: '15 июня 2025',
      weekdayLabel: 'Воскресенье',
      monthKey: '2025-06',
      monthLabel: 'Июнь 2025',
    });
  });

  it('не падает на битой дате письма', () => {
    expect(formatLetterDate('not-a-date')).toEqual({
      dateLabel: 'not-a-date',
      weekdayLabel: '',
      monthKey: 'invalid',
      monthLabel: 'not-a-date',
    });
  });

  it('собирает HTML книги и экранирует текст письма', () => {
    const html = buildLetterBookHtml('classic', payload);

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Том писем');
    expect(html).toContain('Анна');
    expect(html).toContain('Иван');
    expect(html).toContain('Привет, &lt;мир&gt;');
    expect(html).toContain('Тема &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('для альбома ставит свой заголовок', () => {
    const html = buildLetterBookHtml('album', payload);
    expect(html).toContain('Мы ждали');
  });

  it('собирает списки и маркер в HTML письма', () => {
    const html = buildLetterBookHtml('classic', {
      ...payload,
      letters: [
        {
          ...payload.letters[0],
          document: {
            version: 1,
            blocks: [
              {
                id: 'p1',
                type: 'paragraph',
                list: 'bullet',
                spans: [
                  {
                    id: 's1',
                    text: 'первый',
                    style: {
                      ...DEFAULT_DIARY_TEXT_STYLE,
                      fontId: 'taylor-sans-bold',
                      highlight: '#FFE566',
                    },
                  },
                ],
              },
              {
                id: 'p2',
                type: 'paragraph',
                list: 'bullet',
                spans: [{ id: 's2', text: 'второй', style: DEFAULT_DIARY_TEXT_STYLE }],
              },
            ],
          },
        },
      ],
    });

    expect(html).toContain('<ul class="letter-list">');
    expect(html).toContain('<li>');
    expect(html).toContain('первый');
    expect(html).toContain('background:#FFE566');
    expect(html).toContain('font-weight:700');
  });
});
