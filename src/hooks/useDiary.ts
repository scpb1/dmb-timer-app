import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as FileSystem from 'expo-file-system';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { Image, InteractionManager } from 'react-native';
import { parseISO } from 'date-fns';
import { useFocusEffect } from '@react-navigation/native';

import type { DiaryDocument, DiaryEntry, DiaryKind, DiaryListItem, LetterTheme } from '@/types/diary';
import type { TrackerMood } from '@/types/trackers';
import { CONFIG_KEYS } from '@/types/config';
import {
  getActiveDatabaseProfile,
  getConfig,
  ensureDiaryPreviewBackfill,
  getDiaryCalendarMarks,
  getDiaryEntry,
  getDiaryEntryById,
  getDiaryListByKind,
  getLetterThemeById,
  getLetterThemeTitlesByIds,
  getLetterThemes,
  getUsedLetterThemeIds,
  subscribeDiaryPreviewUpdates,
  sealDiaryLetter,
  upsertDiaryEntry,
} from '@/services/database';
import { createDiaryId } from '@/utils/diaryContent';
import { mergeDiaryListPreviews } from '@/utils/diaryMeta';
import { isOwnedDiaryPhotoUri } from '@/utils/diary/ownedPhoto';
import {
  buildDisplayHolidays,
  buildHolidayLetterThemesForDate,
  isHolidayThemeId,
  parseHolidaysStorage,
  resolveHolidayThemeTitle,
} from '@/utils/holidayCalculations';
import { logger } from '@/utils/logger';
import { imageExtension } from '@/utils/mediaExtension';
import { DIARY_MEDIA_DIRECTORY, DIARY_SANDBOX_MEDIA_DIRECTORY } from '@/constants/mediaDirectories';
import { rescheduleAppNotifications } from '@/services/holidayNotifications';

export { isOwnedDiaryPhotoUri };

const DIARY_PHOTO_MAX_SIDE = 2048;

async function diaryMediaDirectoryName(): Promise<string> {
  const profile = await getActiveDatabaseProfile();
  return profile === 'sandbox' ? DIARY_SANDBOX_MEDIA_DIRECTORY : DIARY_MEDIA_DIRECTORY;
}

async function ensureDiaryDirectory(): Promise<string> {
  const base = FileSystem.documentDirectory;
  if (!base) {
    throw new Error('Нет доступа к файловой системе');
  }

  const dir = `${base}${await diaryMediaDirectoryName()}`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function compressDiaryPhoto(sourceUri: string): Promise<string> {
  try {
    const size = await readImageSize(sourceUri);
    const longest = Math.max(size.width, size.height);
    const actions =
      longest > DIARY_PHOTO_MAX_SIDE
        ? [
            size.width >= size.height
              ? { resize: { width: DIARY_PHOTO_MAX_SIDE } }
              : { resize: { height: DIARY_PHOTO_MAX_SIDE } },
          ]
        : [];
    const result = await manipulateAsync(sourceUri, actions, {
      compress: 0.82,
      format: SaveFormat.JPEG,
    });
    return result.uri;
  } catch (error) {
    logger.error('Не удалось сжать фото дневника', error);
    return sourceUri;
  }
}

export async function persistDiaryPhoto(sourceUri: string): Promise<string> {
  const dir = await ensureDiaryDirectory();
  if (sourceUri.startsWith(dir)) {
    return sourceUri;
  }

  const prepared = await compressDiaryPhoto(sourceUri);
  const dest = `${dir}${createDiaryId()}.jpg`;
  try {
    await FileSystem.copyAsync({ from: prepared, to: dest });
    return dest;
  } catch {
    const fallback = `${dir}${createDiaryId()}.${imageExtension(sourceUri)}`;
    await FileSystem.copyAsync({ from: sourceUri, to: fallback });
    return fallback;
  }
}

/** Удаляет копию фото из папки приложения, галерею телефона не трогает */
export async function removeDiaryPhotoIfOwned(uri: string): Promise<void> {
  try {
    if (!isOwnedDiaryPhotoUri(uri)) {
      return;
    }

    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch (error) {
    logger.error('Не удалось удалить фото дневника из файлов приложения', error);
  }
}

export function readImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error),
    );
  });
}

interface UseDiaryEntryKey {
  kind: DiaryKind;
  entryDate?: string;
  entryId?: string;
}

interface UseDiaryEntrySaveInput {
  themeId?: string;
  tags?: string[];
  moods?: TrackerMood[];
}

interface UseDiaryEntryResult {
  isLoading: boolean;
  loadError: boolean;
  entry: DiaryEntry | null;
  reload: () => Promise<void>;
  save: (document: DiaryDocument, extra?: UseDiaryEntrySaveInput) => Promise<boolean>;
  seal: () => Promise<boolean>;
}

/** Загружает одну страницу дневника: личную по дате, письмо по id */
export function useDiaryEntry(kind: DiaryKind, entryDate: string, entryId?: string): UseDiaryEntryResult {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [entry, setEntry] = useState<DiaryEntry | null>(null);
  const requestIdRef = useRef(0);
  const pageRef = useRef<UseDiaryEntryKey>({ kind, entryDate, entryId });
  pageRef.current = { kind, entryDate, entryId };

  const reload = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const requestKind = kind;
    const requestDate = entryDate;
    const requestIdKey = entryId;

    try {
      setIsLoading(true);
      setLoadError(false);
      const next = requestIdKey
        ? await getDiaryEntryById(requestIdKey)
        : await getDiaryEntry(requestKind, requestDate);
      if (requestId !== requestIdRef.current) {
        return;
      }
      setEntry(next);
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      logger.error('Ошибка загрузки дневника', error);
      setEntry(null);
      setLoadError(true);
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [kind, entryDate, entryId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const save = useCallback(
    async (document: DiaryDocument, extra?: UseDiaryEntrySaveInput): Promise<boolean> => {
      const savedKind = kind;
      const savedDate = entryDate;
      const savedId = entryId;
      try {
        const saved = await upsertDiaryEntry({
          id: savedId,
          kind: savedKind,
          entryDate: savedDate,
          themeId: extra?.themeId,
          document,
          tags: extra?.tags,
          moods: extra?.moods,
        });
        const page = pageRef.current;
        const samePage =
          page.kind === savedKind &&
          (savedId ? page.entryId === saved.id : page.entryDate === savedDate);
        if (samePage) {
          setEntry(saved);
          setLoadError(false);
        }
        if (savedKind === 'letter') {
          void rescheduleAppNotifications();
        }
        return true;
      } catch (error) {
        logger.error('Ошибка сохранения дневника', error);
        return false;
      }
    },
    [kind, entryDate, entryId],
  );

  const seal = useCallback(async (): Promise<boolean> => {
    if (!entryId) {
      return false;
    }
    try {
      const sealed = await sealDiaryLetter(entryId);
      if (pageRef.current.entryId === entryId) {
        setEntry(sealed);
      }
      void rescheduleAppNotifications();
      return true;
    } catch (error) {
      logger.error('Ошибка запечатывания письма', error);
      return false;
    }
  }, [entryId]);

  return { isLoading, loadError, entry, reload, save, seal };
}

interface UseLetterThemesResult {
  isLoading: boolean;
  loadError: boolean;
  themes: LetterTheme[];
  usedThemeIds: string[];
  unusedThemes: LetterTheme[];
  resolveTitle: (themeId: string) => string | undefined;
  reload: () => Promise<void>;
}

/** Темы писем и список уже использованных */
export function useLetterThemes(excludeLetterId?: string): UseLetterThemesResult {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [themes, setThemes] = useState<LetterTheme[]>([]);
  const [usedThemeIds, setUsedThemeIds] = useState<string[]>([]);
  const [holidayTitles, setHolidayTitles] = useState<Record<string, string>>({});

  const reload = useCallback(async () => {
    try {
      setIsLoading(true);
      setLoadError(false);
      const [catalogThemes, used, holidaysRaw] = await Promise.all([
        getLetterThemes(),
        getUsedLetterThemeIds(excludeLetterId),
        getConfig(CONFIG_KEYS.HOLIDAYS_DATA),
      ]);

      const letterDate = new Date();
      const holidays = buildDisplayHolidays(parseHolidaysStorage(holidaysRaw), letterDate);
      const holidayThemes = buildHolidayLetterThemesForDate(holidays, letterDate);

      const titles: Record<string, string> = {};
      for (const theme of holidayThemes) {
        titles[theme.id] = theme.title;
      }
      for (const usedId of used) {
        if (isHolidayThemeId(usedId) && !titles[usedId]) {
          const resolved = resolveHolidayThemeTitle(usedId, holidays);
          if (resolved) {
            titles[usedId] = resolved;
          }
        }
      }

      setHolidayTitles(titles);
      setThemes([...holidayThemes, ...catalogThemes]);
      setUsedThemeIds(used);
    } catch (error) {
      logger.error('Ошибка загрузки тем писем', error);
      setThemes([]);
      setUsedThemeIds([]);
      setHolidayTitles({});
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, [excludeLetterId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const unusedThemes = useMemo(
    () => themes.filter((theme) => !usedThemeIds.includes(theme.id)),
    [themes, usedThemeIds],
  );

  const resolveTitle = useCallback(
    (themeId: string) =>
      themes.find((theme) => theme.id === themeId)?.title ?? holidayTitles[themeId],
    [holidayTitles, themes],
  );

  return { isLoading, loadError, themes, usedThemeIds, unusedThemes, resolveTitle, reload };
}

export function useLetterThemeTitle(themeId: string | undefined, entryDate?: string): string | undefined {
  const [title, setTitle] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    if (!themeId) {
      setTitle(undefined);
      return;
    }

    void (async () => {
      try {
        if (isHolidayThemeId(themeId)) {
          const holidaysRaw = await getConfig(CONFIG_KEYS.HOLIDAYS_DATA);
          const letterDate = entryDate ? parseISO(entryDate) : new Date();
          const holidays = buildDisplayHolidays(parseHolidaysStorage(holidaysRaw), letterDate);
          const resolved = resolveHolidayThemeTitle(themeId, holidays);
          if (!cancelled) {
            setTitle(resolved);
          }
          return;
        }

        const theme = await getLetterThemeById(themeId);
        if (!cancelled) {
          setTitle(theme?.title);
        }
      } catch (error) {
        logger.error('Ошибка чтения названия темы письма', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [entryDate, themeId]);

  return title;
}

export function pickRandomTheme(
  themes: LetterTheme[],
  currentId?: string,
): LetterTheme | null {
  if (themes.length === 0) {
    return null;
  }

  const pool = currentId ? themes.filter((theme) => theme.id !== currentId) : themes;
  const source = pool.length > 0 ? pool : themes;
  return source[Math.floor(Math.random() * source.length)] ?? null;
}

/** В день праздника сначала выдаём праздничную тему, иначе случайную из пула */
export function pickPreferredTheme(
  themes: LetterTheme[],
  currentId?: string,
): LetterTheme | null {
  if (currentId) {
    return pickRandomTheme(themes, currentId);
  }

  return themes.find((theme) => isHolidayThemeId(theme.id)) ?? pickRandomTheme(themes);
}

export type DiaryCalendarMarks = Record<
  string,
  { personal?: boolean; letter?: boolean; personalMood?: TrackerMood }
>;

interface UseDiaryEntriesResult {
  isLoading: boolean;
  loadFailed: boolean;
  entries: DiaryListItem[];
  reload: () => Promise<void>;
}

/** Список записей одного вида. Личный дневник не читаем, пока код не введён. */
export function useDiaryEntries(kind: DiaryKind, enabled = true): UseDiaryEntriesResult {
  const [status, setStatus] = useState<'pending' | 'ready' | 'error'>('pending');
  const [entries, setEntries] = useState<DiaryListItem[]>([]);
  const requestIdRef = useRef(0);

  const reload = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    if (!enabled) {
      return;
    }

    setStatus((current) => (current === 'ready' ? current : 'pending'));

    try {
      const next = await getDiaryListByKind(kind);
      if (requestId !== requestIdRef.current) {
        return;
      }
      startTransition(() => {
        setEntries((current) => mergeDiaryListPreviews(current, next));
        setStatus('ready');
      });
      if (kind === 'personal') {
        InteractionManager.runAfterInteractions(() => {
          ensureDiaryPreviewBackfill();
        });
      }
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      logger.error('Ошибка загрузки записей дневника', error);
      setStatus((current) => (current === 'ready' ? current : 'error'));
    }
  }, [enabled, kind]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        return;
      }
      void reload();
    }, [enabled, reload]),
  );

  useEffect(() => {
    if (kind !== 'personal') {
      return;
    }
    return subscribeDiaryPreviewUpdates((updates) => {
      startTransition(() => {
        setEntries((current) => {
          let changed = false;
          const next = current.map((entry) => {
            const preview = updates.get(entry.id);
            if (preview === undefined || preview === entry.preview) {
              return entry;
            }
            changed = true;
            return { ...entry, preview, previewReady: true };
          });
          return changed ? next : current;
        });
      });
    });
  }, [kind]);

  return {
    isLoading: enabled && status === 'pending',
    loadFailed: status === 'error',
    entries,
    reload,
  };
}

/** Названия только тех тем, которые есть в ленте. Весь каталог для списка не нужен. */
export function useLetterListTitles(
  entries: readonly Pick<DiaryListItem, 'themeId'>[],
): (themeId: string) => string | undefined {
  const [titles, setTitles] = useState<Record<string, string>>({});
  const key = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of entries) {
      if (entry.themeId) {
        ids.add(entry.themeId);
      }
    }
    return [...ids].sort().join('\n');
  }, [entries]);

  useEffect(() => {
    let cancelled = false;
    const ids = key ? key.split('\n') : [];
    if (ids.length === 0) {
      setTitles({});
      return;
    }

    void (async () => {
      try {
        const holidayIds = ids.filter((id) => isHolidayThemeId(id));
        const catalogIds = ids.filter((id) => !isHolidayThemeId(id));
        const [catalog, holidaysRaw] = await Promise.all([
          catalogIds.length > 0 ? getLetterThemeTitlesByIds(catalogIds) : Promise.resolve({}),
          holidayIds.length > 0 ? getConfig(CONFIG_KEYS.HOLIDAYS_DATA) : Promise.resolve(null),
        ]);
        if (cancelled) {
          return;
        }

        const next: Record<string, string> = { ...catalog };
        if (holidaysRaw != null) {
          const holidays = buildDisplayHolidays(parseHolidaysStorage(holidaysRaw), new Date());
          for (const id of holidayIds) {
            const title = resolveHolidayThemeTitle(id, holidays);
            if (title) {
              next[id] = title;
            }
          }
        }
        setTitles(next);
      } catch (error) {
        logger.error('Ошибка чтения названий тем писем', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [key]);

  return useCallback((themeId: string) => titles[themeId], [titles]);
}

/** Точки календаря дневника. Обновляется, когда экран снова в фокусе. */
export function useDiaryCalendar() {
  const [marks, setMarks] = useState<DiaryCalendarMarks>({});

  const reload = useCallback(async () => {
    try {
      const loaded = await getDiaryCalendarMarks();
      const next: DiaryCalendarMarks = {};
      for (const date of loaded.personal) {
        next[date] = {
          ...next[date],
          personal: true,
          personalMood: loaded.personalMoods[date],
        };
      }
      for (const date of loaded.letter) {
        next[date] = { ...next[date], letter: true };
      }
      setMarks(next);
    } catch (error) {
      logger.error('Ошибка загрузки календаря дневника', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return { marks, reload };
}
