import * as FileSystem from 'expo-file-system';

import {
  DIARY_MEDIA_DIRECTORY,
  DIARY_SANDBOX_MEDIA_DIRECTORY,
  SANDBOX_MEDIA_DIRECTORY,
} from '@/constants/mediaDirectories';

export function isOwnedDiaryPhotoUri(uri: string): boolean {
  const base = FileSystem.documentDirectory;
  if (!base || !uri) {
    return false;
  }

  return [
    `${base}${DIARY_MEDIA_DIRECTORY}`,
    `${base}${DIARY_SANDBOX_MEDIA_DIRECTORY}`,
    `${base}${SANDBOX_MEDIA_DIRECTORY}`,
  ].some((prefix) => uri.startsWith(prefix));
}
