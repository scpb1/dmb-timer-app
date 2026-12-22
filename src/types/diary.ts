import type { TrackerMood } from '@/types/trackers';

export type DiaryKind = 'personal' | 'letter';

export type DiaryFontId = string;

export type DiaryListKind = 'bullet' | 'numbered';

export interface DiaryTextStyle {
  fontId: DiaryFontId;
  fontSize: number;
  color: string;
  italic: boolean;
  underline: boolean;
  highlight: string | null;
}

export interface DiaryTextSpan {
  id: string;
  text: string;
  style: DiaryTextStyle;
}

export interface DiaryParagraphBlock {
  id: string;
  type: 'paragraph';
  spans: DiaryTextSpan[];
  list?: DiaryListKind;
}

export interface DiaryImageBlock {
  id: string;
  type: 'image';
  uri: string;
  widthRatio: number;
  aspectRatio: number;
}

export type DiaryBlock = DiaryParagraphBlock | DiaryImageBlock;

export interface DiaryDocument {
  version: 1;
  blocks: DiaryBlock[];
}

export interface DiaryEntry {
  id: string;
  kind: DiaryKind;
  entryDate: string;
  themeId?: string;
  document: DiaryDocument;
  tags: string[];
  moods: TrackerMood[];
  sealed: boolean;
  updatedAt: string;
}

/** Строка ленты: без тела записи, только то, что видно в списке. */
export interface DiaryListItem {
  id: string;
  kind: DiaryKind;
  entryDate: string;
  themeId?: string;
  preview: string;
  previewReady: boolean;
  tags: string[];
  moods: TrackerMood[];
  sealed: boolean;
  updatedAt: string;
}

export interface LetterTheme {
  id: string;
  title: string;
  sortOrder: number;
}

export const DIARY_FONT_SIZES = [14, 16, 18, 22, 28] as const;

export const DEFAULT_DIARY_FONT_ID = 'taylor-sans';

export const DEFAULT_DIARY_TEXT_COLOR = '#3E3630';

export const DIARY_HIGHLIGHT_COLORS = ['#FFE566', '#C5E17A', '#FF9EC8', '#7EC8FF', '#FFC07A'] as const;

export const DEFAULT_DIARY_TEXT_STYLE: DiaryTextStyle = {
  fontId: DEFAULT_DIARY_FONT_ID,
  fontSize: 18,
  color: DEFAULT_DIARY_TEXT_COLOR,
  italic: false,
  underline: false,
  highlight: null,
};

export const DIARY_MIN_PHOTO_RATIO = 1 / 6;
export const DIARY_DEFAULT_PHOTO_RATIO = 0.72;
export const DIARY_THEME_SPIN_TICKS = 18;
export const DIARY_THEME_SPIN_DURATION_MS = 2_000;
export const DIARY_THEME_SLOT_HEIGHT = 102;
export const DIARY_THEME_EDGE_FADE = 48;
export const LETTER_THEME_TITLE_MAX_LENGTH = 80;
export const LETTER_THEME_SEARCH_DEBOUNCE_MS = 350;
export const CUSTOM_LETTER_THEME_ID_PREFIX = 'custom-';
export const DIARY_TAG_MAX_LENGTH = 24;
export const DIARY_TAG_LIMIT = 8;

export function isCustomLetterThemeId(id: string): boolean {
  return id.startsWith(CUSTOM_LETTER_THEME_ID_PREFIX);
}

export { SEED_LETTER_THEMES } from '@/data/letterThemes';
