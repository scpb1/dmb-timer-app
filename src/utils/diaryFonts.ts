import { typography } from '@/theme/typography';
import { DEFAULT_DIARY_FONT_ID } from '@/types/diary';

export type DiaryFontSource = 'bundled' | 'user';

export interface DiaryFontFace {
  id: string;
  label: string;
  fontFamily: string;
  source: DiaryFontSource;
}

export const BUILTIN_DIARY_FONTS: readonly DiaryFontFace[] = [
  {
    id: 'taylor-sans-light',
    label: 'Taylor Sans Light',
    fontFamily: typography.fontFamily.sansLight,
    source: 'bundled',
  },
  {
    id: DEFAULT_DIARY_FONT_ID,
    label: 'Taylor Sans Regular',
    fontFamily: typography.fontFamily.sans,
    source: 'bundled',
  },
  {
    id: 'taylor-sans-bold',
    label: 'Taylor Sans Bold',
    fontFamily: typography.fontFamily.sansBold,
    source: 'bundled',
  },
];

let userDiaryFonts: readonly DiaryFontFace[] = [];

export function registerUserDiaryFonts(fonts: readonly DiaryFontFace[]): void {
  userDiaryFonts = fonts;
}

export function listDiaryFonts(): DiaryFontFace[] {
  return [...BUILTIN_DIARY_FONTS, ...userDiaryFonts];
}

export function getDiaryFont(fontId: string | null | undefined): DiaryFontFace | undefined {
  if (!fontId) {
    return undefined;
  }
  return listDiaryFonts().find((font) => font.id === fontId);
}

export function migrateDiaryFontId(fontId: unknown, bold = false): string {
  const raw = typeof fontId === 'string' && fontId.trim() ? fontId.trim() : DEFAULT_DIARY_FONT_ID;
  const legacySystem = raw === 'system' || raw === 'dmb-timer-sans';
  if (legacySystem) {
    return bold ? 'taylor-sans-bold' : DEFAULT_DIARY_FONT_ID;
  }
  if (bold && (raw === DEFAULT_DIARY_FONT_ID || raw === 'taylor-sans-light')) {
    return 'taylor-sans-bold';
  }
  return raw;
}

export function resolveDiaryFontFamily(fontId: string): string {
  return getDiaryFont(fontId)?.fontFamily ?? typography.fontFamily.sans;
}

export function diaryFontLabel(fontId: string): string {
  return getDiaryFont(fontId)?.label ?? getDiaryFont(DEFAULT_DIARY_FONT_ID)?.label ?? 'Taylor Sans Regular';
}

export function diaryFontWeight(fontId: string): number {
  const label = (getDiaryFont(fontId)?.label ?? fontId).toLowerCase();
  if (/(black|heavy|extrabold|extra bold)/.test(label)) {
    return 800;
  }
  if (/\bbold\b/.test(label)) {
    return 700;
  }
  if (/(semibold|semi bold|demibold|demi bold|medium)/.test(label)) {
    return 600;
  }
  if (/(light|thin|extralight|extra light)/.test(label)) {
    return 300;
  }
  return 400;
}
