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
import {
  collectMeetingUris,
  deleteMeetingMedia,
  deleteTrackerFile,
  saveMeetingMedia,
} from '@/utils/trackerMedia';
import { parseMeetingsStorage, serializeMeetingsStorage } from '@/utils/trackerStorage';
import {
  clipTrackerImpressions,
  clipTrackerMoods,
  clipTrackerTitle,
  validateMeetingInput,
} from '@/utils/trackerValidation';
import { getMeetingDurationSeconds } from '@/utils/meetingTime';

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
  loadFailed: boolean;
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

function meetingDuration(input: MeetingEntryInput): number {
  return (
    getMeetingDurationSeconds({
      startTime: input.startTime,
      endTime: input.endTime,
      durationSeconds: input.durationSeconds,
    }) ?? 0
  );
}

/** Загружает и управляет записями встреч */
export function useMeetingTracker(options?: { enabled?: boolean }): UseMeetingTrackerResult {
  const storageRef = useRef<MeetingsStorage>(DEFAULT_MEETINGS_STORAGE);
  const {
    isLoading,
    loadFailed,
    entries,
    persistStorage,
    runExclusive,
    pendingDeletion,
    reload,
    deleteEntry,
    undoDelete,
    canMutateRef,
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
    return runExclusive(async () => {
      if (!canMutateRef.current) {
        return false;
      }
      if (validateMeetingInput(date, input.startTime, input.endTime, input.mediaItems)) {
        return false;
      }

      let copied: MeetingMediaItem[] = [];
      try {
        const id = Crypto.randomUUID();
        const mediaItems = input.mediaItems?.length
          ? await saveMeetingMedia(id, input.mediaItems)
          : undefined;
        copied = (mediaItems ?? []).filter(
          (item) => !(input.mediaItems ?? []).some((original) => original.uri === item.uri),
        );

        const record: MeetingEntry = {
          id,
          date,
          title: clipTrackerTitle(input.title),
          startTime: input.startTime,
          endTime: input.endTime,
          durationSeconds: meetingDuration(input),
          moods: clipTrackerMoods(input.moods),
          mediaItems,
          impressions: clipTrackerImpressions(input.impressions),
          createdAt: formatISO(new Date()),
        };

        await persistStorage({
          entries: [...storageRef.current.entries, record],
        });
        return true;
      } catch (error) {
        logger.error('Ошибка добавления встречи', error);
        await deleteMeetingMedia(copied);
        return false;
      }
    });
  }, [canMutateRef, persistStorage, runExclusive]);

  const updateEntry = useCallback(async (id: string, date: string, input: MeetingEntryInput): Promise<boolean> => {
    return runExclusive(async () => {
      if (!canMutateRef.current) {
        return false;
      }
      if (validateMeetingInput(date, input.startTime, input.endTime, input.mediaItems)) {
        return false;
      }

      const existing = storageRef.current.entries.find((entry) => entry.id === id);
      if (!existing) {
        return false;
      }

      let copied: MeetingMediaItem[] = [];
      try {
        const nextItems = input.mediaItems ?? [];
        const mediaItems = nextItems.length > 0 ? await saveMeetingMedia(id, nextItems) : undefined;
        const previousUris = new Set(collectMeetingUris(existing.mediaItems));
        copied = (mediaItems ?? []).filter((item) => !previousUris.has(item.uri));

        const nextStorage: MeetingsStorage = {
          entries: storageRef.current.entries.map((entry) =>
            entry.id === id
              ? {
                  ...entry,
                  date,
                  title: clipTrackerTitle(input.title),
                  startTime: input.startTime,
                  endTime: input.endTime,
                  durationSeconds: meetingDuration(input),
                  moods: clipTrackerMoods(input.moods),
                  mediaItems,
                  impressions: clipTrackerImpressions(input.impressions),
                }
              : entry,
          ),
        };

        await persistStorage(nextStorage);

        const nextUris = new Set(collectMeetingUris(mediaItems));
        await deleteMeetingMedia((existing.mediaItems ?? []).filter((item) => !nextUris.has(item.uri)));
        return true;
      } catch (error) {
        logger.error('Ошибка обновления встречи', error);
        for (const item of copied) {
          await deleteTrackerFile(item.uri);
        }
        return false;
      }
    });
  }, [canMutateRef, persistStorage, runExclusive]);

  return {
    isLoading,
    loadFailed,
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
