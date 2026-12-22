import { PixelRatio } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

import {
  WIDGET_BACKGROUND_DIRECTORY,
  WIDGET_BACKGROUND_SANDBOX_DIRECTORY,
} from '@/constants/mediaDirectories';
import { getActiveDatabaseProfile } from '@/services/database/profile';
import { registerMemoryCacheReset } from '@/services/memoryCaches';
import { coverCropPixels } from '@/utils/coverImageFrame';
import { logger } from '@/utils/logger';
import { sanitizeWidgetBackgroundUri } from '@/utils/widgetDraft';
import { cropFileName } from '@/utils/widgetCropName';
import { widgetImageDp } from '@/utils/widgetLayout';

const cropCache = new Map<string, string>();
const cropInflight = new Map<string, Promise<string | null>>();
const TMP_MAX_AGE_MS = 10 * 60 * 1000;

registerMemoryCacheReset(() => {
  cropCache.clear();
  cropInflight.clear();
});

export function normalizeWidgetImageUri(uri?: string | null): string | null {
  return sanitizeWidgetBackgroundUri(uri);
}

async function cropDirectory(): Promise<string | null> {
  if (!FileSystem.documentDirectory) {
    return null;
  }
  const profile = await getActiveDatabaseProfile();
  const relative =
    profile === 'sandbox' ? WIDGET_BACKGROUND_SANDBOX_DIRECTORY : WIDGET_BACKGROUND_DIRECTORY;
  return `${FileSystem.documentDirectory}${relative}crop/`;
}

export { cropFileName } from '@/utils/widgetCropName';

async function cropFileExists(uri: string): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(uri);
  return Boolean(info.exists && !info.isDirectory);
}

async function writeCropAtomically(from: string, destination: string): Promise<void> {
  if (await cropFileExists(destination)) {
    return;
  }
  const temporary = `${destination}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await FileSystem.copyAsync({ from, to: temporary });
  if (await cropFileExists(destination)) {
    await FileSystem.deleteAsync(temporary, { idempotent: true });
    return;
  }
  try {
    await FileSystem.moveAsync({ from: temporary, to: destination });
  } catch (error) {
    if (await cropFileExists(destination)) {
      await FileSystem.deleteAsync(temporary, { idempotent: true });
      return;
    }
    throw error;
  }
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
  const directory = await cropDirectory();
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
  if (probe.uri !== destination && probe.uri !== cropped.uri) {
    await FileSystem.deleteAsync(probe.uri, { idempotent: true }).catch(() => undefined);
  }
  if (cropped.uri !== destination) {
    await FileSystem.deleteAsync(cropped.uri, { idempotent: true }).catch(() => undefined);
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
    if (await cropFileExists(cached)) {
      return cached;
    }
    cropCache.delete(cacheKey);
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

export async function expectedCropUris(options: {
  uri?: string | null;
  focusX: number;
  focusY: number;
  widthDp: number;
  heightDp: number;
}): Promise<string[]> {
  const uri = sanitizeWidgetBackgroundUri(options.uri);
  const directory = await cropDirectory();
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
  const directory = await cropDirectory();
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
  const now = Date.now();
  await Promise.all(
    files.map(async (name) => {
      const uri = `${directory}${name}`;
      if (name.endsWith('.tmp')) {
        const tmp = await FileSystem.getInfoAsync(uri);
        const modified = tmp.exists && 'modificationTime' in tmp ? tmp.modificationTime * 1000 : 0;
        if (modified > 0 && now - modified < TMP_MAX_AGE_MS) {
          return;
        }
        await FileSystem.deleteAsync(uri, { idempotent: true });
        return;
      }
      if (!keep.has(uri) && !keep.has(name) && !keep.has(uri.replace('file://', ''))) {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      }
    }),
  );
}

export function forgetMissingCropCache(): void {
  cropCache.clear();
}
