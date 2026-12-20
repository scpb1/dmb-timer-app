import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

import { WIDGET_BACKGROUND_DIRECTORY } from '@/constants/mediaDirectories';
import { sanitizeWidgetBackgroundUri } from '@/utils/widgetDraft';

const WIDGET_BACKGROUND_MAX_SIDE = 1600;

function getBackgroundDirectory(): string {
  if (!FileSystem.documentDirectory) {
    throw new Error('Нет доступа к файловой системе');
  }

  return `${FileSystem.documentDirectory}${WIDGET_BACKGROUND_DIRECTORY}`;
}

export function normalizeStoredWidgetUri(uri?: string | null): string | null {
  return sanitizeWidgetBackgroundUri(uri);
}

/** Копирует фото фона виджета в документы приложения и уменьшает длинную сторону. */
export async function persistWidgetBackground(sourceUri: string): Promise<string> {
  const directory = getBackgroundDirectory();
  const directoryInfo = await FileSystem.getInfoAsync(directory);

  if (!directoryInfo.exists) {
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  }

  const destination = `${directory}background-${Date.now()}.jpg`;
  try {
    const probe = await manipulateAsync(sourceUri, [], { format: SaveFormat.JPEG });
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
    await FileSystem.copyAsync({ from: prepared.uri, to: destination });
  } catch (error) {
    throw error instanceof Error ? error : new Error('widget-background-prepare-failed');
  }
  return destination.startsWith('file://') ? destination : `file://${destination}`;
}

export async function removeWidgetBackground(uri?: string | null): Promise<void> {
  const normalized = sanitizeWidgetBackgroundUri(uri);
  if (!normalized || !normalized.startsWith(getBackgroundDirectory())) {
    return;
  }

  await FileSystem.deleteAsync(normalized, { idempotent: true });
}

export async function clearWidgetBackgrounds(): Promise<void> {
  const directory = getBackgroundDirectory();
  const info = await FileSystem.getInfoAsync(directory);
  if (info.exists) {
    await FileSystem.deleteAsync(directory, { idempotent: true });
  }
}
