import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { Image } from 'react-native';

import {
  CALL_AUDIO_DIRECTORY,
  CALL_AUDIO_SANDBOX_DIRECTORY,
  MEETING_MEDIA_DIRECTORY,
  MEETING_MEDIA_SANDBOX_DIRECTORY,
} from '@/constants/mediaDirectories';
import { getActiveDatabaseProfile } from '@/services/database';
import { MEETING_VIDEO_MAX_BYTES, type MeetingMediaItem } from '@/types/trackers';
import { audioExtension, imageExtension, videoExtension } from '@/utils/mediaExtension';
import { logger } from '@/utils/logger';

const MEETING_PHOTO_MAX_SIDE = 2048;

export class TrackerMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TrackerMediaError';
  }
}

function documentBase(): string {
  const base = FileSystem.documentDirectory;
  if (!base) {
    throw new TrackerMediaError('Нет доступа к файловой системе');
  }
  return base;
}

export function trackerMediaPrefixes(): string[] {
  const base = FileSystem.documentDirectory;
  if (!base) {
    return [];
  }
  return [
    `${base}${CALL_AUDIO_DIRECTORY}`,
    `${base}${MEETING_MEDIA_DIRECTORY}`,
    `${base}${CALL_AUDIO_SANDBOX_DIRECTORY}`,
    `${base}${MEETING_MEDIA_SANDBOX_DIRECTORY}`,
  ];
}

export function isOwnedTrackerUri(uri: string | undefined): boolean {
  if (!uri) {
    return false;
  }
  return trackerMediaPrefixes().some((prefix) => uri.startsWith(prefix));
}

async function callAudioDirectoryName(): Promise<string> {
  const profile = await getActiveDatabaseProfile();
  return profile === 'sandbox' ? CALL_AUDIO_SANDBOX_DIRECTORY : CALL_AUDIO_DIRECTORY;
}

async function meetingMediaDirectoryName(): Promise<string> {
  const profile = await getActiveDatabaseProfile();
  return profile === 'sandbox' ? MEETING_MEDIA_SANDBOX_DIRECTORY : MEETING_MEDIA_DIRECTORY;
}

async function ensureDirectory(directoryName: string): Promise<string> {
  const dir = `${documentBase()}${directoryName}`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function fileSize(uri: string): Promise<number | undefined> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && 'size' in info ? info.size : undefined;
  } catch {
    return undefined;
  }
}

async function deleteCachedCopy(uri: string): Promise<void> {
  const cache = FileSystem.cacheDirectory;
  if (!cache || !uri.startsWith(cache)) {
    return;
  }
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Кэш после копии не обязан исчезнуть.
  }
}

function readImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error),
    );
  });
}

async function compressMeetingPhoto(sourceUri: string): Promise<string> {
  try {
    const size = await readImageSize(sourceUri);
    const longest = Math.max(size.width, size.height);
    const actions =
      longest > MEETING_PHOTO_MAX_SIDE
        ? [
            size.width >= size.height
              ? { resize: { width: MEETING_PHOTO_MAX_SIDE } }
              : { resize: { height: MEETING_PHOTO_MAX_SIDE } },
          ]
        : [];
    const result = await manipulateAsync(sourceUri, actions, {
      compress: 0.82,
      format: SaveFormat.JPEG,
    });
    return result.uri;
  } catch (error) {
    logger.error('Не удалось сжать фото встречи', error);
    return sourceUri;
  }
}

export async function deleteTrackerFile(uri: string | undefined): Promise<void> {
  if (!uri || !isOwnedTrackerUri(uri)) {
    return;
  }

  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch (error) {
    logger.error('Ошибка удаления файла трекера', error);
  }
}

export async function saveCallAudio(sourceUri: string, entryId: string): Promise<string> {
  const dir = await ensureDirectory(await callAudioDirectoryName());
  if (sourceUri.startsWith(dir)) {
    return sourceUri;
  }

  const dest = `${dir}${entryId}-${Crypto.randomUUID()}.${audioExtension(sourceUri)}`;
  try {
    await FileSystem.copyAsync({ from: sourceUri, to: dest });
    await deleteCachedCopy(sourceUri);
    return dest;
  } catch (error) {
    logger.error('Ошибка сохранения аудио', error);
    throw new TrackerMediaError('Не удалось сохранить аудио');
  }
}

function meetingExtension(uri: string, mediaType: MeetingMediaItem['type']): string {
  return mediaType === 'video' ? videoExtension(uri) : imageExtension(uri);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  let stopped = false;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!stopped && nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      try {
        results[current] = await mapper(items[current], current);
      } catch (error) {
        stopped = true;
        throw error;
      }
    }
  });

  await Promise.all(workers);
  return results;
}

export async function saveMeetingMedia(
  entryId: string,
  items: MeetingMediaItem[],
): Promise<MeetingMediaItem[]> {
  const dir = await ensureDirectory(await meetingMediaDirectoryName());
  const copiedNew: MeetingMediaItem[] = [];

  try {
    return await mapWithConcurrency(items, 2, async (item) => {
      if (item.uri.startsWith(dir) || isOwnedTrackerUri(item.uri)) {
        return item;
      }

      if (item.type === 'video') {
        const size = await fileSize(item.uri);
        if (typeof size === 'number' && size > MEETING_VIDEO_MAX_BYTES) {
          throw new TrackerMediaError('Видео больше 80 МБ');
        }
      }

      const source = item.type === 'photo' ? await compressMeetingPhoto(item.uri) : item.uri;
      const dest = `${dir}${entryId}-${Crypto.randomUUID()}.${
        item.type === 'photo' ? 'jpg' : meetingExtension(item.uri, item.type)
      }`;
      await FileSystem.copyAsync({ from: source, to: dest });
      const savedItem = { uri: dest, type: item.type };
      copiedNew.push(savedItem);
      await deleteCachedCopy(item.uri);
      if (source !== item.uri) {
        await deleteCachedCopy(source);
      }
      return savedItem;
    });
  } catch (error) {
    for (const item of copiedNew) {
      await deleteTrackerFile(item.uri);
    }
    if (error instanceof TrackerMediaError) {
      throw error;
    }
    logger.error('Ошибка сохранения медиа', error);
    throw new TrackerMediaError('Не удалось сохранить фото или видео');
  }
}

export async function deleteMeetingMedia(items?: MeetingMediaItem[]): Promise<void> {
  if (!items?.length) {
    return;
  }

  for (const item of items) {
    await deleteTrackerFile(item.uri);
  }
}

export function collectMeetingUris(items?: MeetingMediaItem[]): string[] {
  return (items ?? []).map((item) => item.uri);
}
