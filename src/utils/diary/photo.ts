import { DIARY_MIN_PHOTO_RATIO } from '@/types/diary';

export function clampPhotoRatio(ratio: number): number {
  'worklet';
  return Math.min(1, Math.max(DIARY_MIN_PHOTO_RATIO, ratio));
}

export function clampPhotoSize(
  width: number,
  height: number,
  workWidth: number,
  workHeight: number,
): { width: number; height: number } {
  const safeWorkWidth = Math.max(1, workWidth);
  const safeWorkHeight = Math.max(1, workHeight);
  const aspect = width > 0 && height > 0 ? width / height : 4 / 3;
  const minWidth = safeWorkWidth * DIARY_MIN_PHOTO_RATIO;
  const minHeight = safeWorkHeight * DIARY_MIN_PHOTO_RATIO;

  let nextWidth = width;
  let nextHeight = nextWidth / aspect;

  if (nextWidth > safeWorkWidth) {
    nextWidth = safeWorkWidth;
    nextHeight = nextWidth / aspect;
  }
  if (nextHeight > safeWorkHeight) {
    nextHeight = safeWorkHeight;
    nextWidth = nextHeight * aspect;
  }
  if (nextWidth < minWidth) {
    nextWidth = minWidth;
    nextHeight = nextWidth / aspect;
  }
  if (nextHeight < minHeight) {
    nextHeight = minHeight;
    nextWidth = nextHeight * aspect;
  }
  if (nextWidth > safeWorkWidth) {
    nextWidth = safeWorkWidth;
    nextHeight = nextWidth / aspect;
  }
  if (nextHeight > safeWorkHeight) {
    nextHeight = safeWorkHeight;
    nextWidth = nextHeight * aspect;
  }

  return {
    width: Math.max(1, nextWidth),
    height: Math.max(1, nextHeight),
  };
}
