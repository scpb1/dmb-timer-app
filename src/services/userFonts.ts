import * as FileSystem from 'expo-file-system';
import * as Font from 'expo-font';

import { USER_FONTS_DIRECTORY } from '@/constants/mediaDirectories';
import type { DiaryFontFace } from '@/utils/diaryFonts';
import { logger } from '@/utils/logger';

const CATALOG_FILE = 'catalog.json';

interface UserFontCatalogV1 {
  version: 1;
  fonts: Array<{
    id: string;
    label: string;
    fileName: string;
    fontFamily: string;
  }>;
}

const EMPTY_CATALOG: UserFontCatalogV1 = { version: 1, fonts: [] };

export async function userFontsDirectory(): Promise<string> {
  const base = FileSystem.documentDirectory;
  if (!base) {
    throw new Error('Нет доступа к файловой системе');
  }

  const dir = `${base}${USER_FONTS_DIRECTORY}`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function readCatalog(dir: string): Promise<UserFontCatalogV1> {
  const path = `${dir}${CATALOG_FILE}`;
  const info = await FileSystem.getInfoAsync(path);
  if (!info.exists) {
    await FileSystem.writeAsStringAsync(path, JSON.stringify(EMPTY_CATALOG));
    return EMPTY_CATALOG;
  }

  try {
    const raw = await FileSystem.readAsStringAsync(path);
    const parsed = JSON.parse(raw) as UserFontCatalogV1;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.fonts)) {
      return EMPTY_CATALOG;
    }
    return parsed;
  } catch (error) {
    logger.error('Не удалось прочитать каталог пользовательских шрифтов', error);
    return EMPTY_CATALOG;
  }
}

/** Готовит папку и подключает загруженные пользователем шрифты. Пока каталог пустой. */
export async function loadUserDiaryFonts(): Promise<DiaryFontFace[]> {
  try {
    const dir = await userFontsDirectory();
    const catalog = await readCatalog(dir);
    const loaded: DiaryFontFace[] = [];

    for (const font of catalog.fonts) {
      if (!font?.id || !font.fileName || !font.fontFamily || !font.label) {
        continue;
      }
      const uri = `${dir}${font.fileName}`;
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) {
        continue;
      }
      try {
        await Font.loadAsync({ [font.fontFamily]: uri });
        loaded.push({
          id: font.id,
          label: font.label,
          fontFamily: font.fontFamily,
          source: 'user',
        });
      } catch (error) {
        logger.error(`Не удалось загрузить шрифт ${font.label}`, error);
      }
    }

    return loaded;
  } catch (error) {
    logger.error('Не удалось подготовить папку шрифтов', error);
    return [];
  }
}
