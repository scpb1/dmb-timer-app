import {
  DEFAULT_DIARY_TEXT_STYLE,
  DIARY_DEFAULT_PHOTO_RATIO,
  type DiaryBlock,
  type DiaryDocument,
  type DiaryListKind,
  type DiaryParagraphBlock,
  type DiaryTextSpan,
  type DiaryTextStyle,
} from '@/types/diary';

import { normalizeHex } from '@/utils/color';
import { clampPhotoRatio } from '@/utils/diary/photo';
import { cloneStyle, createDiaryId, createEmptyDocument, createEmptyParagraph } from '@/utils/diary/text';
import { migrateDiaryFontId } from '@/utils/diaryFonts';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeStoredList(value: unknown): DiaryListKind | undefined {
  return value === 'bullet' || value === 'numbered' ? value : undefined;
}

function normalizeStoredStyle(style: unknown): DiaryTextStyle {
  if (!style || typeof style !== 'object') {
    return cloneStyle(DEFAULT_DIARY_TEXT_STYLE);
  }

  const raw = style as Partial<DiaryTextStyle> & { bold?: unknown };
  const highlight =
    typeof raw.highlight === 'string' && normalizeHex(raw.highlight)
      ? (normalizeHex(raw.highlight) as string)
      : null;
  return {
    fontId: migrateDiaryFontId(raw.fontId, raw.bold === true),
    fontSize:
      isFiniteNumber(raw.fontSize) && raw.fontSize > 0
        ? Math.min(48, Math.max(10, raw.fontSize))
        : DEFAULT_DIARY_TEXT_STYLE.fontSize,
    color:
      typeof raw.color === 'string' && normalizeHex(raw.color)
        ? (normalizeHex(raw.color) as string)
        : DEFAULT_DIARY_TEXT_STYLE.color,
    italic: raw.italic === true,
    underline: raw.underline === true,
    highlight,
  };
}

function normalizeStoredSpan(span: unknown): DiaryTextSpan | null {
  if (!span || typeof span !== 'object') {
    return null;
  }

  const raw = span as Partial<DiaryTextSpan>;
  if (typeof raw.text !== 'string') {
    return null;
  }

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : createDiaryId(),
    text: raw.text,
    style: normalizeStoredStyle(raw.style),
  };
}

function emptyParagraph(id: string): DiaryParagraphBlock {
  const block = createEmptyParagraph();
  return { ...block, id };
}

function normalizeStoredBlock(block: unknown): DiaryBlock | null {
  if (!block || typeof block !== 'object') {
    return null;
  }

  const raw = block as {
    id?: unknown;
    type?: unknown;
    spans?: unknown;
    uri?: unknown;
    aspectRatio?: unknown;
    widthRatio?: unknown;
  };
  if (typeof raw.id !== 'string' || !raw.id) {
    return null;
  }

  if (raw.type === 'paragraph') {
    if (!Array.isArray(raw.spans)) {
      return emptyParagraph(raw.id);
    }

    const spans = raw.spans
      .map((span) => normalizeStoredSpan(span))
      .filter((span): span is DiaryTextSpan => span !== null);
    if (spans.length === 0) {
      return emptyParagraph(raw.id);
    }

    const list = normalizeStoredList((raw as { list?: unknown }).list);
    return list ? { id: raw.id, type: 'paragraph', spans, list } : { id: raw.id, type: 'paragraph', spans };
  }

  if (raw.type === 'image') {
    if (typeof raw.uri !== 'string' || !raw.uri || !isFiniteNumber(raw.aspectRatio) || raw.aspectRatio <= 0) {
      return null;
    }

    return {
      id: raw.id,
      type: 'image',
      uri: raw.uri,
      aspectRatio: raw.aspectRatio,
      widthRatio: clampPhotoRatio(
        isFiniteNumber(raw.widthRatio) ? raw.widthRatio : DIARY_DEFAULT_PHOTO_RATIO,
      ),
    };
  }

  return null;
}

/** null — запись нельзя безопасно открыть: битый JSON или неизвестная версия. */
export function tryParseDiaryDocument(raw: string | null | undefined): DiaryDocument | null {
  if (!raw) {
    return createEmptyDocument();
  }

  try {
    const parsed = JSON.parse(raw) as DiaryDocument;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.blocks)) {
      return null;
    }

    const blocks = parsed.blocks
      .map((block) => normalizeStoredBlock(block))
      .filter((block): block is DiaryBlock => block !== null);

    return {
      version: 1,
      blocks: blocks.length > 0 ? blocks : createEmptyDocument().blocks,
    };
  } catch {
    return null;
  }
}

export function parseDiaryDocument(raw: string | null | undefined): DiaryDocument {
  return tryParseDiaryDocument(raw) ?? createEmptyDocument();
}

export function serializeDiaryDocument(document: DiaryDocument): string {
  return JSON.stringify(document);
}

export function documentsEqual(a: DiaryDocument, b: DiaryDocument): boolean {
  return serializeDiaryDocument(a) === serializeDiaryDocument(b);
}
