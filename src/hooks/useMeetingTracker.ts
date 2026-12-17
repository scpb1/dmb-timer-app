import { useCallback, useRef } from 'react';
import { formatISO } from 'date-fns';
import * as Crypto from 'expo-crypto';

import { CONFIG_KEYS } from '@/types/config';
import {
  type MeetingEntry,
  type MeetingMediaItem,
  type MeetingsStorage,
  DEFAULT_MEETINGS_STORAGE,
  type TrackerMood,
} from '@/types/trackers';
import { createConfigJsonStore } from '@/services/configJsonStore';
import { useStoredEntryList } from '@/hooks/useStoredEntryList';
import { logger } from '@/utils/logger';
import { deleteMeetingMedia, saveMeetingMedia } from '@/utils/trackerMedia';
import { parseMeetingsStorage, serializeMeetingsStorage } from '@/utils/trackerStorage';

interface MeetingEntryInput {
  title?: string;
  startTime?: string;
  endTime?: string;
  durationSeconds: number;
  moods?: TrackerMood[];
  mediaItems?: MeetingMediaItem[];
  impressions?: string;
}

interface PendingDeletion {
  entry: MeetingEntry;
  storageSnapshot: MeetingsStorage;
}

interface UseMeetingTrackerResult {
  isLoading: boolean;
  entries: MeetingEntry[];
  pendingDeletion: PendingDeletion | null;
  reload: () => Promise<void>;
  addEntry: (date: string, input: MeetingEntryInput) => Promise<boolean>;
  updateEntry: (id: string, date: string, input: MeetingEntryInput) => Promise<boolean>;
  deleteEntry: (id: string) => Promise<void>;
  undoDelete: () => Promise<void>;
}

const meetingsStore = createConfigJsonStore<MeetingsStorage>({
  key: CONFIG_KEYS.TRACKERS_MEETINGS_DATA,
  parse: parseMeetingsStorage,
  remember: true,
  serialize: serializeMeetingsStorage,
});

/** Загружает и управляет записями встреч */
export function useMeetingTracker(options?: { enabled?: boolean }): UseMeetingTrackerResult {
  const storageRef = useRef<MeetingsStorage>(DEFAULT_MEETINGS_STORAGE);
  const {
    isLoading,
    entries,
    applyStorage,
    pendingDeletion,
    reload,
    deleteEntry,
    undoDelete,
  } = useStoredEntryList<MeetingEntry, MeetingsStorage>({
    store: meetingsStore,
    storageRef,
    enabled: options?.enabled,
    loadError: 'Ошибка загрузки встреч',
    deleteError: 'Ошибка удаления встречи',
    releaseEntry: async (entry) => {
      await deleteMeetingMedia(entry.mediaItems);
    },
  });

  const addEntry = useCallback(async (date: string, input: MeetingEntryInput): Promise<boolean> => {
    try {
      const id = Crypto.randomUUID();
      const mediaItems = input.mediaItems?.length
        ? await saveMeetingMedia(id, input.mediaItems)
        : undefined;

      const record: MeetingEntry = {
        id,
        date,
        title: input.title?.trim() || undefined,
        startTime: input.startTime,
        endTime: input.endTime,
        durationSeconds: input.durationSeconds,
        moods: input.moods?.length ? input.moods : undefined,
        mediaItems,
        impressions: input.impressions?.trim() || undefined,
        createdAt: formatISO(new Date()),
      };

      const nextStorage: MeetingsStorage = {
        entries: [...storageRef.current.entries, record],
      };
      await meetingsStore.save(nextStorage);
      applyStorage(nextStorage);
      return true;
    } catch (error) {
      logger.error('Ошибка добавления встречи', error);
      return false;
    }
  }, [applyStorage]);

  const updateEntry = useCallback(async (id: string, date: string, input: MeetingEntryInput): Promise<boolean> => {
    try {
      const existing = storageRef.current.entries.find((entry) => entry.id === id);
      if (!existing) {
        return false;
      }

      const nextItems = input.mediaItems ?? [];
      const nextUris = new Set(nextItems.map((item) => item.uri));
      await deleteMeetingMedia((existing.mediaItems ?? []).filter((item) => !nextUris.has(item.uri)));
      const mediaItems = nextItems.length > 0 ? await saveMeetingMedia(id, nextItems) : undefined;

      const nextStorage: MeetingsStorage = {
        entries: storageRef.current.entries.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                date,
                title: input.title?.trim() || undefined,
                startTime: input.startTime,
                endTime: input.endTime,
                durationSeconds: input.durationSeconds,
                moods: input.moods?.length ? input.moods : undefined,
                mediaItems,
                impressions: input.impressions?.trim() || undefined,
              }
            : entry,
        ),
      };

      await meetingsStore.save(nextStorage);
      applyStorage(nextStorage);
      return true;
    } catch (error) {
      logger.error('Ошибка обновления встречи', error);
      return false;
    }
  }, [applyStorage]);

  return {
    isLoading,
    entries,
    pendingDeletion,
    reload,
    addEntry,
    updateEntry,
    deleteEntry,
    undoDelete,
  };
}

export type { MeetingEntryInput };
