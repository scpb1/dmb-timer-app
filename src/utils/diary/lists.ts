import type { DiaryBlock, DiaryListKind, DiaryParagraphBlock } from '@/types/diary';

export function toggleParagraphList(
  blocks: DiaryBlock[],
  blockId: string,
  kind: DiaryListKind,
): DiaryBlock[] {
  return blocks.map((block) => {
    if (block.id !== blockId || block.type !== 'paragraph') {
      return block;
    }
    if (block.list === kind) {
      return { id: block.id, type: 'paragraph', spans: block.spans };
    }
    return { ...block, list: kind };
  });
}

export function numberedListIndex(blocks: readonly DiaryBlock[], index: number): number {
  const block = blocks[index];
  if (!block || block.type !== 'paragraph' || block.list !== 'numbered') {
    return 0;
  }

  let count = 1;
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const previous = blocks[cursor];
    if (previous.type !== 'paragraph' || previous.list !== 'numbered') {
      break;
    }
    count += 1;
  }
  return count;
}

export function paragraphListMarker(blocks: readonly DiaryBlock[], index: number): string | null {
  const block = blocks[index];
  if (!block || block.type !== 'paragraph' || !block.list) {
    return null;
  }
  if (block.list === 'bullet') {
    return '•';
  }
  return `${numberedListIndex(blocks, index)}.`;
}

export function paragraphListKind(block: DiaryBlock | undefined): DiaryListKind | null {
  if (!block || block.type !== 'paragraph') {
    return null;
  }
  return block.list ?? null;
}

export function isListParagraph(
  block: DiaryBlock,
): block is DiaryParagraphBlock & { list: DiaryListKind } {
  return block.type === 'paragraph' && (block.list === 'bullet' || block.list === 'numbered');
}
