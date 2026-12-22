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
import { deleteTrackerFile, isOwnedTrackerUri, saveCallAudio } from '@/utils/trackerMedia';
import { parseCallsStorage, serializeCallsStorage } from '@/utils/trackerStorage';
import {
  clipTrackerImpressions,
  clipTrackerMoods,
  clipTrackerTitle,
  validateCallInput,
} from '@/utils/trackerValidation';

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
  loadFailed: boolean;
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

async function persistCallAudio(
  entryId: string,
  inputUri: string | undefined,
  previousUri: string | undefined,
): Promise<{ audioUri?: string; copiedUri?: string }> {
  if (!inputUri) {
    return {};
  }
  if (inputUri === previousUri || isOwnedTrackerUri(inputUri)) {
    return { audioUri: inputUri };
  }
  const saved = await saveCallAudio(inputUri, entryId);
  return { audioUri: saved, copiedUri: saved };
}

/** Загружает и управляет записями звонков */
export function useCallTracker(options?: { enabled?: boolean }): UseCallTrackerResult {
  const storageRef = useRef<CallsStorage>(DEFAULT_CALLS_STORAGE);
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
    return runExclusive(async () => {
      if (!canMutateRef.current) {
        return false;
      }
      if (validateCallInput(date, input.durationSeconds)) {
        return false;
      }

      let copiedUri: string | undefined;
      try {
        const id = Crypto.randomUUID();
        const audio = await persistCallAudio(id, input.audioUri, undefined);
        copiedUri = audio.copiedUri;

        const record: CallEntry = {
          id,
          date,
          title: clipTrackerTitle(input.title),
          durationSeconds: input.durationSeconds,
          moods: clipTrackerMoods(input.moods),
          audioUri: audio.audioUri,
          audioName: audio.audioUri ? input.audioName : undefined,
          impressions: clipTrackerImpressions(input.impressions),
          createdAt: formatISO(new Date()),
        };

        await persistStorage({
          entries: [...storageRef.current.entries, record],
        });
        return true;
      } catch (error) {
        logger.error('Ошибка добавления звонка', error);
        await deleteTrackerFile(copiedUri);
        return false;
      }
    });
  }, [canMutateRef, persistStorage, runExclusive]);

  const updateEntry = useCallback(async (id: string, date: string, input: CallEntryInput): Promise<boolean> => {
    return runExclusive(async () => {
      if (!canMutateRef.current) {
        return false;
      }
      if (validateCallInput(date, input.durationSeconds)) {
        return false;
      }

      const existing = storageRef.current.entries.find((entry) => entry.id === id);
      if (!existing) {
        return false;
      }

      let copiedUri: string | undefined;
      try {
        const audio = await persistCallAudio(id, input.audioUri, existing.audioUri);
        copiedUri = audio.copiedUri;
        const nextStorage: CallsStorage = {
          entries: storageRef.current.entries.map((entry) =>
            entry.id === id
              ? {
                  ...entry,
                  date,
                  title: clipTrackerTitle(input.title),
                  durationSeconds: input.durationSeconds,
                  moods: clipTrackerMoods(input.moods),
                  audioUri: audio.audioUri,
                  audioName: audio.audioUri ? input.audioName : undefined,
                  impressions: clipTrackerImpressions(input.impressions),
                }
              : entry,
          ),
        };

        await persistStorage(nextStorage);
        if (existing.audioUri && existing.audioUri !== audio.audioUri) {
          await deleteTrackerFile(existing.audioUri);
        }
        return true;
      } catch (error) {
        logger.error('Ошибка обновления звонка', error);
        await deleteTrackerFile(copiedUri);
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

export type { CallEntryInput };
