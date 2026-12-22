import { useEffect, useState } from 'react';
import { Image } from 'react-native';

import { registerMemoryCacheReset } from '@/services/memoryCaches';

export interface ImageSize {
  width: number;
  height: number;
}

const sizeCache = new Map<string, ImageSize>();

registerMemoryCacheReset(() => {
  sizeCache.clear();
});

interface ImageSizeState {
  size: ImageSize | null;
  failed: boolean;
}

export function useImageSizeState(uri: string | null | undefined): ImageSizeState {
  const [state, setState] = useState<ImageSizeState>(() => {
    const cached = uri ? sizeCache.get(uri) : undefined;
    return cached ? { size: cached, failed: false } : { size: null, failed: false };
  });

  useEffect(() => {
    if (!uri) {
      setState((prev) => (prev.size == null && !prev.failed ? prev : { size: null, failed: false }));
      return;
    }

    const cached = sizeCache.get(uri);
    if (cached) {
      setState((prev) =>
        prev.size === cached && !prev.failed ? prev : { size: cached, failed: false },
      );
      return;
    }

    let cancelled = false;
    setState({ size: null, failed: false });
    Image.getSize(
      uri,
      (width, height) => {
        if (cancelled) {
          return;
        }
        if (width <= 0 || height <= 0) {
          setState({ size: null, failed: true });
          return;
        }
        const next = { width, height };
        sizeCache.set(uri, next);
        setState({ size: next, failed: false });
      },
      () => {
        if (!cancelled) {
          setState({ size: null, failed: true });
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [uri]);

  return state;
}

export function useImageSize(uri: string | null | undefined): ImageSize | null {
  return useImageSizeState(uri).size;
}
