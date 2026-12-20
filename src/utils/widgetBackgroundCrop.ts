import { useEffect, useState } from 'react';
import { PixelRatio } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

import { WIDGET_BACKGROUND_DIRECTORY } from '@/constants/mediaDirectories';
import { coverCropPixels } from '@/utils/coverImageFrame';
import { logger } from '@/utils/logger';
import { sanitizeWidgetBackgroundUri } from '@/utils/widgetDraft';
import { cropFileName } from '@/utils/widgetCropName';
import { widgetImageDp } from '@/utils/widgetLayout';

const cropCache = new Map<string, string>();
const cropInflight = new Map<string, Promise<string | null>>();

export function normalizeWidgetImageUri(uri?: string | null): string | null {
  return sanitizeWidgetBackgroundUri(uri);
}

function cropDirectory(): string | null {
  if (!FileSystem.documentDirectory) {
    return null;
  }
  return `${FileSystem.documentDirectory}${WIDGET_BACKGROUND_DIRECTORY}crop/`;
}

export { cropFileName } from '@/utils/widgetCropName';

async function writeCropAtomically(from: string, destination: string): Promise<void> {
  const temporary = `${destination}.tmp`;
  await FileSystem.copyAsync({ from, to: temporary });
  const existing = await FileSystem.getInfoAsync(destination);
  if (existing.exists) {
    await FileSystem.deleteAsync(destination, { idempotent: true });
  }
  await FileSystem.moveAsync({ from: temporary, to: destination });
}

function currentPixelRatio(): number {
  return Math.min(3, Math.max(1, PixelRatio.get()));
}

function cropCacheKey(options: {
  uri: string;
  focusX: number;
  focusY: number;
  widthDp: number;
  heightDp: number;
  stamp: string;
  pixelRatio?: number;
}): string {
  const imageDp = widgetImageDp(options.widthDp, options.heightDp);
  const pixelRatio = options.pixelRatio ?? currentPixelRatio();
  return `${options.uri}|${options.focusX.toFixed(4)}|${options.focusY.toFixed(4)}|${imageDp.width}x${imageDp.height}|${pixelRatio}|${options.stamp}`;
}

async function sourceStamp(uri: string): Promise<string | null> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory) {
    return null;
  }
  return `${info.modificationTime ?? 0}:${info.size ?? 0}`;
}

async function cropCoverOnce(options: {
  uri: string;
  focusX: number;
  focusY: number;
  widthDp: number;
  heightDp: number;
  cacheKey: string;
}): Promise<string | null> {
  const directory = cropDirectory();
  const destination = directory ? `${directory}${cropFileName(options.cacheKey)}` : null;
  if (destination) {
    const existing = await FileSystem.getInfoAsync(destination);
    if (existing.exists) {
      cropCache.set(options.cacheKey, destination);
      return destination;
    }
  }

  const imageDp = widgetImageDp(options.widthDp, options.heightDp);
  const pixelRatio = currentPixelRatio();
  const container = {
    width: Math.max(1, Math.round(imageDp.width * pixelRatio)),
    height: Math.max(1, Math.round(imageDp.height * pixelRatio)),
  };

  const probe = await manipulateAsync(options.uri, [], { format: SaveFormat.JPEG });
  if (probe.width < 2 || probe.height < 2) {
    logger.error('Не удалось кадрировать фон виджета: bad-size');
    return null;
  }

  const crop = coverCropPixels(
    { width: probe.width, height: probe.height },
    container,
    options.focusX,
    options.focusY,
  );
  const cropped = await manipulateAsync(
    options.uri,
    [
      {
        crop: {
          originX: crop.originX,
          originY: crop.originY,
          width: Math.min(crop.width, probe.width - crop.originX),
          height: Math.min(crop.height, probe.height - crop.originY),
        },
      },
      { resize: { width: container.width, height: container.height } },
    ],
    { compress: 0.85, format: SaveFormat.JPEG },
  );

  if (!directory || !destination) {
    cropCache.set(options.cacheKey, cropped.uri);
    return cropped.uri;
  }
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  }
  const ready = await FileSystem.getInfoAsync(destination);
  if (!ready.exists) {
    await writeCropAtomically(cropped.uri, destination);
  }
  cropCache.set(options.cacheKey, destination);
  return destination;
}

export async function resolveWidgetBackgroundImage(options: {
  uri?: string | null;
  focusX: number;
  focusY: number;
  widthDp: number;
  heightDp: number;
}): Promise<string | null> {
  const uri = sanitizeWidgetBackgroundUri(options.uri);
  if (!uri) {
    return null;
  }

  const stamp = await sourceStamp(uri);
  if (!stamp) {
    logger.error('Не удалось кадрировать фон виджета: missing-file');
    return null;
  }

  const cacheKey = cropCacheKey({
    uri,
    focusX: options.focusX,
    focusY: options.focusY,
    widthDp: options.widthDp,
    heightDp: options.heightDp,
    stamp,
  });
  const cached = cropCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const inflight = cropInflight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const work = cropCoverOnce({
    uri,
    focusX: options.focusX,
    focusY: options.focusY,
    widthDp: options.widthDp,
    heightDp: options.heightDp,
    cacheKey,
  })
    .catch((error) => {
      logger.error('Не удалось кадрировать фон виджета: manipulate', error);
      return null;
    })
    .finally(() => {
      cropInflight.delete(cacheKey);
    });

  cropInflight.set(cacheKey, work);
  return work;
}

export function useWidgetBackgroundImage(
  uri: string | null | undefined,
  focusX: number,
  focusY: number,
  widthDp: number,
  heightDp: number,
): string | null {
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const normalized = sanitizeWidgetBackgroundUri(uri);
    if (!normalized) {
      setResolved(null);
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
      if (alive) {
        setResolved(next);
      }
    });
    return () => {
      alive = false;
    };
  }, [uri, focusX, focusY, widthDp, heightDp]);

  return resolved;
}

export async function expectedCropUris(options: {
  uri?: string | null;
  focusX: number;
  focusY: number;
  widthDp: number;
  heightDp: number;
}): Promise<string[]> {
  const uri = sanitizeWidgetBackgroundUri(options.uri);
  const directory = cropDirectory();
  if (!uri || !directory) {
    return [];
  }
  const stamp = await sourceStamp(uri);
  if (!stamp) {
    return [];
  }
  return [1, 2, 3].map(
    (pixelRatio) =>
      `${directory}${cropFileName(
        cropCacheKey({
          uri,
          focusX: options.focusX,
          focusY: options.focusY,
          widthDp: options.widthDp,
          heightDp: options.heightDp,
          stamp,
          pixelRatio,
        }),
      )}`,
  );
}

export async function sweepWidgetCrops(
  items: {
    uri?: string | null;
    focusX: number;
    focusY: number;
    widthDp: number;
    heightDp: number;
  }[],
): Promise<void> {
  const keep = (await Promise.all(items.map((item) => expectedCropUris(item)))).flat();
  await clearUnusedWidgetCrops(keep);
}

export async function clearUnusedWidgetCrops(keepUris: readonly string[]): Promise<void> {
  const directory = cropDirectory();
  if (!directory) {
    return;
  }
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) {
    return;
  }
  const keep = new Set(
    keepUris.flatMap((uri) => [uri, uri.replace('file://', ''), uri.split('/').pop() ?? '']),
  );
  const files = await FileSystem.readDirectoryAsync(directory);
  await Promise.all(
    files.map(async (name) => {
      const uri = `${directory}${name}`;
      if (!keep.has(uri) && !keep.has(name) && !keep.has(uri.replace('file://', ''))) {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      }
    }),
  );
}
