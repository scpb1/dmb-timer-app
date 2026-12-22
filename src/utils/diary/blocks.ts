import { format, startOfDay } from 'date-fns';

import type { DiaryBlock, DiaryImageBlock, DiaryTextStyle } from '@/types/diary';
import type { DddCountMode } from '@/types/timer';
import { displayedRemainingDdd } from '@/utils/timer/centerDisplay';
import { calculateServiceProgress } from '@/utils/timer/progress';

import { createEmptyParagraph, isParagraphEmpty } from '@/utils/diary/text';

const DIARY_DATE_STAMP = /^\d{4}-\d{2}-\d{2}$/;

export function isDiaryDateStamp(stamp: string | null | undefined): stamp is string {
  if (!stamp || !DIARY_DATE_STAMP.test(stamp)) {
    return false;
  }

  const [year, month, day] = stamp.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function todayDiaryDateStamp(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

/** Нормализует дату страницы: битая или будущая становится сегодняшней. */
export function resolveDiaryDateStamp(stamp: string | null | undefined): string {
  const today = todayDiaryDateStamp();
  if (!isDiaryDateStamp(stamp) || stamp > today) {
    return today;
  }
  return stamp;
}

export function parseDateStamp(stamp: string): Date {
  const safe = resolveDiaryDateStamp(stamp);
  const [year, month, day] = safe.split('-').map(Number);
  return startOfDay(new Date(year, month - 1, day));
}

function noonOnDiaryStamp(stamp: string): Date {
  const [year, month, day] = stamp.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * Подпись счёта на дату записи.
 * До призыва — «N ддп», в службе — «N ддд», в день дембеля — «дембель», после — «N дпд».
 * Число ддд совпадает с режимом таймера: календарные дни или полные сутки на полдень этой даты.
 * Без даты дембеля подписи нет: не к чему привязать день.
 */
export function diaryEntryCountLabel(
  stamp: string,
  demobilizationDate: Date | null | undefined,
  enlistmentDate: Date | null | undefined = null,
  dddCountMode: DddCountMode = 'calendar',
): string | null {
  if (!demobilizationDate || !isDiaryDateStamp(stamp)) {
    return null;
  }

  const atNoon = noonOnDiaryStamp(stamp);
  const progress = calculateServiceProgress(enlistmentDate ?? atNoon, demobilizationDate, atNoon);

  if (enlistmentDate && progress.phase === 'before') {
    return `${progress.daysUntilStart} ддп`;
  }
  if (progress.phase === 'after') {
    return progress.daysAfterEnd === 0 ? 'дембель' : `${progress.daysAfterEnd} дпд`;
  }
  return `${displayedRemainingDdd(progress, dddCountMode)} ддд`;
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
