import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

import {
  WIDGET_BACKGROUND_DIRECTORY,
  WIDGET_BACKGROUND_SANDBOX_DIRECTORY,
} from '@/constants/mediaDirectories';
import { getActiveDatabaseProfile } from '@/services/database/profile';
import { getConfig } from '@/services/database';
import { CONFIG_KEYS } from '@/types/config';
import { logger } from '@/utils/logger';
import { sanitizeWidgetBackgroundUri } from '@/utils/widgetDraft';
import { loadWidgetInstanceStore, widgetInstanceUris } from '@/utils/widgetInstances';
import { parseWidgetStudioSettings, widgetBackgroundUris } from '@/utils/widgetStudio';

const WIDGET_BACKGROUND_MAX_SIDE = 1600;

function knownBackgroundDirectories(): string[] {
  if (!FileSystem.documentDirectory) {
    return [];
  }
  return [
    `${FileSystem.documentDirectory}${WIDGET_BACKGROUND_DIRECTORY}`,
    `${FileSystem.documentDirectory}${WIDGET_BACKGROUND_SANDBOX_DIRECTORY}`,
  ];
}

export async function getWidgetBackgroundDirectory(): Promise<string> {
  if (!FileSystem.documentDirectory) {
    throw new Error('Нет доступа к файловой системе');
  }
  const profile = await getActiveDatabaseProfile();
  const relative =
    profile === 'sandbox' ? WIDGET_BACKGROUND_SANDBOX_DIRECTORY : WIDGET_BACKGROUND_DIRECTORY;
  return `${FileSystem.documentDirectory}${relative}`;
}

export function normalizeStoredWidgetUri(uri?: string | null): string | null {
  return sanitizeWidgetBackgroundUri(uri);
}

async function deleteTempUri(uri?: string | null, keep?: string): Promise<void> {
  if (!uri || uri === keep) {
    return;
  }
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

/** Копирует фото фона виджета в документы приложения и уменьшает длинную сторону. */
export async function persistWidgetBackground(sourceUri: string): Promise<string> {
  const directory = await getWidgetBackgroundDirectory();
  const directoryInfo = await FileSystem.getInfoAsync(directory);

  if (!directoryInfo.exists) {
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  }

  const destination = `${directory}background-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  let probeUri: string | null = null;
  let preparedUri: string | null = null;
  try {
    const probe = await manipulateAsync(sourceUri, [], { format: SaveFormat.JPEG });
    probeUri = probe.uri;
    const longest = Math.max(probe.width, probe.height, 1);
    const actions =
      longest > WIDGET_BACKGROUND_MAX_SIDE
        ? [
            probe.width >= probe.height
              ? { resize: { width: WIDGET_BACKGROUND_MAX_SIDE } }
              : { resize: { height: WIDGET_BACKGROUND_MAX_SIDE } },
          ]
        : [];
    const prepared =
      actions.length > 0
        ? await manipulateAsync(sourceUri, actions, { compress: 0.85, format: SaveFormat.JPEG })
        : probe;
    preparedUri = prepared.uri;
    await FileSystem.copyAsync({ from: prepared.uri, to: destination });
  } catch (error) {
    throw error instanceof Error ? error : new Error('widget-background-prepare-failed');
  } finally {
    await deleteTempUri(probeUri, destination);
    await deleteTempUri(preparedUri, destination);
  }
  return destination.startsWith('file://') ? destination : `file://${destination}`;
}

export async function removeWidgetBackground(uri?: string | null): Promise<void> {
  const normalized = sanitizeWidgetBackgroundUri(uri);
  if (!normalized) {
    return;
  }
  const allowed = knownBackgroundDirectories().some((directory) => normalized.startsWith(directory));
  if (!allowed) {
    return;
  }

  await FileSystem.deleteAsync(normalized, { idempotent: true });
}

export async function dropWidgetBackgroundIfUnused(
  uri: string | null | undefined,
  extraKeep: string[] = [],
): Promise<void> {
  const normalized = sanitizeWidgetBackgroundUri(uri);
  if (!normalized || extraKeep.includes(normalized) || (uri != null && extraKeep.includes(uri))) {
    return;
  }
  try {
    const raw = await getConfig(CONFIG_KEYS.WIDGET_STUDIO_DATA);
    const settings = parseWidgetStudioSettings(raw);
    const instances = await loadWidgetInstanceStore();
    const used = [...widgetBackgroundUris(settings), ...widgetInstanceUris(instances), ...extraKeep];
    if (used.includes(normalized) || (uri != null && used.includes(uri))) {
      return;
    }
    await removeWidgetBackground(normalized);
  } catch (error) {
    logger.error('Не удалось проверить фон виджета перед удалением', error);
  }
}

export async function clearWidgetBackgrounds(): Promise<void> {
  const directory = await getWidgetBackgroundDirectory();
  const info = await FileSystem.getInfoAsync(directory);
  if (info.exists) {
    await FileSystem.deleteAsync(directory, { idempotent: true });
  }
}
