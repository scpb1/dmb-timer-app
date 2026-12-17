export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function shareCaptureDelay(hasPhotoBackground: boolean): number {
  return hasPhotoBackground ? 420 : 220;
}
