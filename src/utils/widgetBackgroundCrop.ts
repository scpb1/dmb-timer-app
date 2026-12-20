import { useEffect, useState } from 'react';
import { Image, PixelRatio } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

import { WIDGET_BACKGROUND_DIRECTORY } from '@/constants/mediaDirectories';
import { coverCropPixels } from '@/utils/coverImageFrame';
import { logger } from '@/utils/logger';
import { widgetImageDp } from '@/utils/widgetLayout';

const cropCache = new Map<string, string>();

export function normalizeWidgetImageUri(uri?: string | null): string | null {
  if (!uri) {
    return null;
  }
  if (
    uri.startsWith('file://') ||
    uri.startsWith('content://') ||
    uri.startsWith('http://') ||
    uri.startsWith('https://') ||
    uri.startsWith('data:')
  ) {
    return uri;
  }
  if (uri.startsWith('/')) {
    return `file://${uri}`;
  }
  return uri;
}

function cropDirectory(): string | null {
  if (!FileSystem.documentDirectory) {
    return null;
  }
  return `${FileSystem.documentDirectory}${WIDGET_BACKGROUND_DIRECTORY}crop/`;
}

function cropFileName(cacheKey: string): string {
  let hash = 0;
  for (let index = 0; index < cacheKey.length; index += 1) {
    hash = (hash * 31 + cacheKey.charCodeAt(index)) | 0;
  }
  return `crop-${(hash >>> 0).toString(16)}.jpg`;
}

function imageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

export async function resolveWidgetBackgroundImage(options: {
  uri?: string | null;
  focusX: number;
  focusY: number;
  widthDp: number;
  heightDp: number;
}): Promise<string | null> {
  const uri = normalizeWidgetImageUri(options.uri);
  if (!uri || !uri.startsWith('file://')) {
    return uri;
  }

  const imageDp = widgetImageDp(options.widthDp, options.heightDp);
  const cacheKey = `${uri}|${options.focusX.toFixed(4)}|${options.focusY.toFixed(4)}|${imageDp.width}x${imageDp.height}`;
  const cached = cropCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const source = await imageSize(uri);
    if (source.width < 2 || source.height < 2) {
      return uri;
    }
    const pixelRatio = Math.min(3, Math.max(1, PixelRatio.get()));
    const container = {
      width: Math.max(1, Math.round(imageDp.width * pixelRatio)),
      height: Math.max(1, Math.round(imageDp.height * pixelRatio)),
    };
    const crop = coverCropPixels(source, container, options.focusX, options.focusY);
    const cropped = await manipulateAsync(
      uri,
      [
        {
          crop: {
            originX: crop.originX,
            originY: crop.originY,
            width: Math.min(crop.width, source.width - crop.originX),
            height: Math.min(crop.height, source.height - crop.originY),
          },
        },
        { resize: { width: container.width } },
      ],
      { compress: 0.85, format: SaveFormat.JPEG },
    );

    const directory = cropDirectory();
    if (!directory) {
      cropCache.set(cacheKey, cropped.uri);
      return cropped.uri;
    }
    const info = await FileSystem.getInfoAsync(directory);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    }
    const destination = `${directory}${cropFileName(cacheKey)}`;
    const existing = await FileSystem.getInfoAsync(destination);
    if (!existing.exists) {
      await FileSystem.copyAsync({ from: cropped.uri, to: destination });
    }
    cropCache.set(cacheKey, destination);
    return destination;
  } catch (error) {
    logger.error('Не удалось кадрировать фон виджета', error);
    try {
      const pixelRatio = Math.min(3, Math.max(1, PixelRatio.get()));
      const resized = await manipulateAsync(
        uri,
        [{ resize: { width: Math.max(1, Math.round(imageDp.width * pixelRatio)) } }],
        { compress: 0.85, format: SaveFormat.JPEG },
      );
      return resized.uri;
    } catch (resizeError) {
      logger.error('Не удалось уменьшить фон виджета', resizeError);
      return uri;
    }
  }
}

export function useWidgetBackgroundImage(
  uri: string | null | undefined,
  focusX: number,
  focusY: number,
  widthDp: number,
  heightDp: number,
): string | null {
  const [resolved, setResolved] = useState(() => normalizeWidgetImageUri(uri));

  useEffect(() => {
    let alive = true;
    const normalized = normalizeWidgetImageUri(uri);
    setResolved(normalized);
    if (!normalized) {
      return () => {
        alive = false;
      };
    }
    void resolveWidgetBackgroundImage({
      uri: normalized,
      focusX,
      focusY,
      widthDp,
      heightDp,
    }).then((next) => {
      if (alive && next) {
        setResolved(next);
      }
    });
    return () => {
      alive = false;
    };
  }, [uri, focusX, focusY, widthDp, heightDp]);

  return resolved;
}
