import type { DiaryBlock, DiaryImageBlock, DiaryTextStyle } from '@/types/diary';

import { createEmptyParagraph, isParagraphEmpty } from '@/utils/diary/text';

export function parseDateStamp(stamp: string): Date {
  const [year, month, day] = stamp.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function insertImageAtCursor(
  blocks: DiaryBlock[],
  focusedIndex: number | null,
  image: DiaryImageBlock,
  typingStyle: DiaryTextStyle,
): DiaryBlock[] {
  const next = [...blocks];
  const emptyParagraph = createEmptyParagraph(typingStyle);

  if (next.length === 0) {
    return [image, emptyParagraph];
  }

  const index = focusedIndex == null ? next.length - 1 : Math.min(Math.max(0, focusedIndex), next.length - 1);
  const focused = next[index];

  if (focused?.type === 'paragraph' && isParagraphEmpty(focused)) {
    next.splice(index, 1, image);
    const after = next[index + 1];
    if (!after || after.type !== 'paragraph') {
      next.splice(index + 1, 0, emptyParagraph);
    }
    return next;
  }

  next.splice(index + 1, 0, image);
  const after = next[index + 2];
  if (!after || after.type !== 'paragraph') {
    next.splice(index + 2, 0, emptyParagraph);
  }
  return next;
}

export function removeBlock(blocks: DiaryBlock[], blockId: string): DiaryBlock[] {
  const next = blocks.filter((block) => block.id !== blockId);
  if (next.length === 0) {
    return [createEmptyParagraph()];
  }
  if (next.every((block) => block.type === 'image')) {
    return [...next, createEmptyParagraph()];
  }
  return next;
}

export function moveBlock(blocks: DiaryBlock[], blockId: string, toIndex: number): DiaryBlock[] {
  const fromIndex = blocks.findIndex((block) => block.id === blockId);
  if (fromIndex < 0) {
    return blocks;
  }

  const next = [...blocks];
  const [item] = next.splice(fromIndex, 1);
  const clamped = Math.min(Math.max(0, toIndex), next.length);
  next.splice(clamped, 0, item);
  return next;
}

export function dropIndexForY(
  layouts: { id: string; y: number; height: number }[],
  dropY: number,
): number {
  if (layouts.length === 0) {
    return 0;
  }

  for (let index = 0; index < layouts.length; index += 1) {
    const layout = layouts[index];
    const midpoint = layout.y + layout.height / 2;
    if (dropY < midpoint) {
      return index;
    }
  }

  return layouts.length - 1;
}
