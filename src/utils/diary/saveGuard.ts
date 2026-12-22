import type { DiaryDocument } from '@/types/diary';

import { isDocumentBlank } from '@/utils/diary/text';

/** Пустой черновик не должен затирать уже сохранённую непустую страницу. */
export function shouldRefuseEmptyOverwrite(
  next: DiaryDocument,
  existing: DiaryDocument | null | undefined,
): boolean {
  return isDocumentBlank(next) && Boolean(existing && !isDocumentBlank(existing));
}

export type DiaryPersistDecision = 'skip' | 'save' | 'confirm-clear';

/** Как редактор должен поступить с текущим черновиком. */
export function decideDiaryPersist(input: {
  next: DiaryDocument;
  existing: DiaryDocument | null | undefined;
  startFresh: boolean;
  exitEditing: boolean;
  dirty: boolean;
}): DiaryPersistDecision {
  if (!input.dirty) {
    return 'skip';
  }
  if (input.startFresh && isDocumentBlank(input.next)) {
    return 'skip';
  }
  if (shouldRefuseEmptyOverwrite(input.next, input.existing)) {
    return input.exitEditing ? 'confirm-clear' : 'skip';
  }
  return 'save';
}

export function collectDiaryImageUris(document: DiaryDocument): string[] {
  return document.blocks
    .filter((block): block is Extract<DiaryDocument['blocks'][number], { type: 'image' }> => block.type === 'image')
    .map((block) => block.uri)
    .filter(Boolean);
}
