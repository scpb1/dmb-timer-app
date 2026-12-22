import { DEFAULT_DIARY_FONT_ID } from '@/types/diary';
import { typography } from '@/theme/typography';
import {
  diaryFontLabel,
  diaryFontWeight,
  listDiaryFonts,
  migrateDiaryFontId,
  resolveDiaryFontFamily,
} from '@/utils/diaryFonts';

describe('diaryFonts', () => {
  it('отдаёт три встроенных начертания Taylor Sans', () => {
    expect(listDiaryFonts().map((font) => font.id)).toEqual([
      'taylor-sans-light',
      'taylor-sans',
      'taylor-sans-bold',
    ]);
    expect(diaryFontLabel(DEFAULT_DIARY_FONT_ID)).toBe('Taylor Sans Regular');
    expect(resolveDiaryFontFamily('taylor-sans-bold')).toBe(typography.fontFamily.sansBold);
  });

  it('поднимает старый system и bold до нового id', () => {
    expect(migrateDiaryFontId('system')).toBe('taylor-sans');
    expect(migrateDiaryFontId('system', true)).toBe('taylor-sans-bold');
    expect(migrateDiaryFontId('dmb-timer-sans', true)).toBe('taylor-sans-bold');
    expect(migrateDiaryFontId('taylor-sans', true)).toBe('taylor-sans-bold');
    expect(migrateDiaryFontId('user-custom')).toBe('user-custom');
  });

  it('оценивает вес по имени начертания', () => {
    expect(diaryFontWeight('taylor-sans-light')).toBe(300);
    expect(diaryFontWeight('taylor-sans')).toBe(400);
    expect(diaryFontWeight('taylor-sans-bold')).toBe(700);
  });
});
