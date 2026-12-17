import { useCallback, useRef } from 'react';
import { formatISO } from 'date-fns';
import * as Crypto from 'expo-crypto';

import { CONFIG_KEYS } from '@/types/config';
import {
  type CallEntry,
  type CallsStorage,
  DEFAULT_CALLS_STORAGE,
  type TrackerMood,
} from '@/types/trackers';
import { createConfigJsonStore } from '@/services/configJsonStore';
import { useStoredEntryList } from '@/hooks/useStoredEntryList';
import { logger } from '@/utils/logger';
import { deleteTrackerFile, saveCallAudio } from '@/utils/trackerMedia';
import { parseCallsStorage, serializeCallsStorage } from '@/utils/trackerStorage';

interface CallEntryInput {
  title?: string;
  durationSeconds: number;
  moods?: TrackerMood[];
  audioUri?: string;
  audioName?: string;
  impressions?: string;
}

interface PendingDeletion {
  entry: CallEntry;
  storageSnapshot: CallsStorage;
}

interface UseCallTrackerResult {
  isLoading: boolean;
  entries: CallEntry[];
  pendingDeletion: PendingDeletion | null;
  reload: () => Promise<void>;
  addEntry: (date: string, input: CallEntryInput) => Promise<boolean>;
  updateEntry: (id: string, date: string, input: CallEntryInput) => Promise<boolean>;
  deleteEntry: (id: string) => Promise<void>;
  undoDelete: () => Promise<void>;
}

const callsStore = createConfigJsonStore<CallsStorage>({
  key: CONFIG_KEYS.TRACKERS_CALLS_DATA,
  parse: parseCallsStorage,
  remember: true,
  serialize: serializeCallsStorage,
});

/** Загружает и управляет записями звонков */
export function useCallTracker(options?: { enabled?: boolean }): UseCallTrackerResult {
  const storageRef = useRef<CallsStorage>(DEFAULT_CALLS_STORAGE);
  const {
    isLoading,
    entries,
    applyStorage,
    pendingDeletion,
    reload,
    deleteEntry,
    undoDelete,
  } = useStoredEntryList<CallEntry, CallsStorage>({
    store: callsStore,
    storageRef,
    enabled: options?.enabled,
    loadError: 'Ошибка загрузки звонков',
    deleteError: 'Ошибка удаления звонка',
    releaseEntry: async (entry) => {
      await deleteTrackerFile(entry.audioUri);
    },
  });

  const addEntry = useCallback(async (date: string, input: CallEntryInput): Promise<boolean> => {
    try {
      const id = Crypto.randomUUID();
      let audioUri = input.audioUri;

      if (audioUri) {
        const saved = await saveCallAudio(audioUri, id);
        audioUri = saved ?? undefined;
      }

      const record: CallEntry = {
        id,
        date,
        title: input.title?.trim() || undefined,
        durationSeconds: input.durationSeconds,
        moods: input.moods?.length ? input.moods : undefined,
        audioUri,
        audioName: input.audioName,
        impressions: input.impressions?.trim() || undefined,
        createdAt: formatISO(new Date()),
      };

      const nextStorage: CallsStorage = {
        entries: [...storageRef.current.entries, record],
      };
      await callsStore.save(nextStorage);
      applyStorage(nextStorage);
      return true;
    } catch (error) {
      logger.error('Ошибка добавления звонка', error);
      return false;
    }
  }, [applyStorage]);

  const updateEntry = useCallback(async (id: string, date: string, input: CallEntryInput): Promise<boolean> => {
    try {
      const existing = storageRef.current.entries.find((entry) => entry.id === id);
      if (!existing) {
        return false;
      }

      let audioUri = input.audioUri;
      let audioName = input.audioName;

      if (input.audioUri && input.audioUri !== existing.audioUri) {
        const saved = await saveCallAudio(input.audioUri, id);
        audioUri = saved ?? existing.audioUri;
        audioName = input.audioName;
        if (existing.audioUri && existing.audioUri !== audioUri) {
          await deleteTrackerFile(existing.audioUri);
        }
      } else if (!input.audioUri && existing.audioUri) {
        await deleteTrackerFile(existing.audioUri);
      }

      const nextStorage: CallsStorage = {
        entries: storageRef.current.entries.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                date,
                title: input.title?.trim() || undefined,
                durationSeconds: input.durationSeconds,
                moods: input.moods?.length ? input.moods : undefined,
                audioUri,
                audioName,
                impressions: input.impressions?.trim() || undefined,
              }
            : entry,
        ),
      };

      await callsStore.save(nextStorage);
      applyStorage(nextStorage);
      return true;
    } catch (error) {
      logger.error('Ошибка обновления звонка', error);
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

export type { CallEntryInput };
