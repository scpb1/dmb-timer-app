import {
  DEFAULT_DIARY_TEXT_STYLE,
  DIARY_DEFAULT_PHOTO_RATIO,
  type DiaryBlock,
  type DiaryDocument,
  type DiaryParagraphBlock,
  type DiaryTextSpan,
  type DiaryTextStyle,
} from '@/types/diary';

import { clampPhotoRatio } from '@/utils/diary/photo';
import { cloneStyle, createDiaryId, createEmptyDocument, createEmptyParagraph } from '@/utils/diary/text';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeStoredStyle(style: unknown): DiaryTextStyle {
  if (!style || typeof style !== 'object') {
    return cloneStyle(DEFAULT_DIARY_TEXT_STYLE);
  }

  const raw = style as Partial<DiaryTextStyle>;
  return {
    fontId: raw.fontId === 'system' ? 'system' : DEFAULT_DIARY_TEXT_STYLE.fontId,
    fontSize:
      isFiniteNumber(raw.fontSize) && raw.fontSize > 0
        ? raw.fontSize
        : DEFAULT_DIARY_TEXT_STYLE.fontSize,
    color: typeof raw.color === 'string' && raw.color.trim() ? raw.color : DEFAULT_DIARY_TEXT_STYLE.color,
    bold: raw.bold === true,
    italic: raw.italic === true,
    underline: raw.underline === true,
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

    return { id: raw.id, type: 'paragraph', spans };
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

export function parseDiaryDocument(raw: string | null | undefined): DiaryDocument {
  if (!raw) {
    return createEmptyDocument();
  }

  try {
    const parsed = JSON.parse(raw) as DiaryDocument;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.blocks)) {
      return createEmptyDocument();
    }

    const blocks = parsed.blocks
      .map((block) => normalizeStoredBlock(block))
      .filter((block): block is DiaryBlock => block !== null);

    return {
      version: 1,
      blocks: blocks.length > 0 ? blocks : createEmptyDocument().blocks,
    };
  } catch {
    return createEmptyDocument();
  }
}

export function serializeDiaryDocument(document: DiaryDocument): string {
  return JSON.stringify(document);
}

export function documentsEqual(a: DiaryDocument, b: DiaryDocument): boolean {
  return serializeDiaryDocument(a) === serializeDiaryDocument(b);
}
