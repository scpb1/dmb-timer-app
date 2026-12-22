import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Alert } from 'react-native';

import { useUndoableDelete } from '@/hooks/useUndoableDelete';
import { logger } from '@/utils/logger';

interface EntryListStorage<TEntry> {
  entries: TEntry[];
}

interface EntryListStore<TStorage> {
  load: () => Promise<{ stored: TStorage }>;
  save: (storage: TStorage) => Promise<unknown>;
}

interface PendingEntryDeletion<TEntry, TStorage> {
  entry: TEntry;
  storageSnapshot: TStorage;
}

interface UseStoredEntryListOptions<TEntry extends { id: string }, TStorage extends EntryListStorage<TEntry>> {
  store: EntryListStore<TStorage>;
  storageRef: MutableRefObject<TStorage>;
  enabled?: boolean;
  loadError: string;
  deleteError: string;
  releaseEntry: (entry: TEntry) => Promise<void>;
}

export function useStoredEntryList<TEntry extends { id: string }, TStorage extends EntryListStorage<TEntry>>({
  store,
  storageRef,
  enabled = true,
  loadError,
  deleteError,
  releaseEntry,
}: UseStoredEntryListOptions<TEntry, TStorage>) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [entries, setEntries] = useState<TEntry[]>([]);
  const releaseEntryRef = useRef(releaseEntry);
  const queueRef = useRef(Promise.resolve());
  const canMutateRef = useRef(false);
  releaseEntryRef.current = releaseEntry;
  canMutateRef.current = ready && !loadFailed;

  const applyStorage = useCallback((storage: TStorage) => {
    storageRef.current = storage;
    setEntries(storage.entries);
  }, [storageRef]);

  const runExclusive = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(task, task);
    queueRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }, []);

  const persistStorage = useCallback(async (storage: TStorage) => {
    await store.save(storage);
    applyStorage(storage);
  }, [applyStorage, store]);

  const {
    pending: pendingDeletion,
    commitCurrent: commitPendingDelete,
    schedule: scheduleUndo,
    undo: undoDeleteInternal,
  } = useUndoableDelete<PendingEntryDeletion<TEntry, TStorage>>({
    onCommit: async (pending) => {
      await releaseEntryRef.current(pending.entry);
    },
    onRestore: async (pending) => {
      await persistStorage(pending.storageSnapshot);
    },
  });

  const reload = useCallback(async () => {
    await runExclusive(async () => {
      try {
        const { stored } = await store.load();
        applyStorage(stored);
        setReady(true);
        setLoadFailed(false);
      } catch (error) {
        logger.error(loadError, error);
        setLoadFailed(true);
      } finally {
        setIsLoading(false);
      }
    });
  }, [applyStorage, loadError, runExclusive, store]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    void reload();
  }, [enabled, reload]);

  const deleteEntry = useCallback(async (id: string) => {
    await runExclusive(async () => {
      if (loadFailed || !ready) {
        Alert.alert('Ошибка', 'Сначала дождитесь загрузки записей');
        return;
      }

      try {
        await commitPendingDelete();

        const target = storageRef.current.entries.find((entry) => entry.id === id);
        if (!target) {
          return;
        }

        const snapshot = storageRef.current;
        const nextStorage = {
          entries: snapshot.entries.filter((entry) => entry.id !== id),
        } as TStorage;

        await persistStorage(nextStorage);
        await scheduleUndo({ entry: target, storageSnapshot: snapshot });
      } catch (error) {
        logger.error(deleteError, error);
        Alert.alert('Ошибка', 'Не удалось удалить запись');
      }
    });
  }, [commitPendingDelete, deleteError, loadFailed, persistStorage, ready, runExclusive, scheduleUndo, storageRef]);

  const undoDelete = useCallback(async () => {
    await runExclusive(async () => {
      try {
        await undoDeleteInternal();
      } catch (error) {
        logger.error(deleteError, error);
        Alert.alert('Ошибка', 'Не удалось вернуть запись');
      }
    });
  }, [deleteError, runExclusive, undoDeleteInternal]);

  return {
    isLoading,
    loadFailed,
    entries,
    applyStorage,
    persistStorage,
    runExclusive,
    pendingDeletion,
    reload,
    deleteEntry,
    undoDelete,
    canMutate: ready && !loadFailed,
    canMutateRef,
  };
}
