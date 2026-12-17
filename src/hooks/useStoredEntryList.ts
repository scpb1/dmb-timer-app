import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';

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
  const [entries, setEntries] = useState<TEntry[]>([]);
  const releaseEntryRef = useRef(releaseEntry);
  releaseEntryRef.current = releaseEntry;

  const applyStorage = useCallback((storage: TStorage) => {
    storageRef.current = storage;
    setEntries(storage.entries);
  }, [storageRef]);

  const {
    pending: pendingDeletion,
    commitCurrent: commitPendingDelete,
    schedule: scheduleUndo,
    undo: undoDelete,
  } = useUndoableDelete<PendingEntryDeletion<TEntry, TStorage>>({
    onCommit: async (pending) => {
      await releaseEntryRef.current(pending.entry);
    },
    onRestore: async (pending) => {
      await store.save(pending.storageSnapshot);
      applyStorage(pending.storageSnapshot);
    },
  });

  const reload = useCallback(async () => {
    try {
      const { stored } = await store.load();
      applyStorage(stored);
    } catch (error) {
      logger.error(loadError, error);
      setEntries([]);
    } finally {
      setIsLoading(false);
    }
  }, [applyStorage, loadError, store]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    void reload();
  }, [enabled, reload]);

  const deleteEntry = useCallback(async (id: string) => {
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

      await store.save(nextStorage);
      applyStorage(nextStorage);
      await scheduleUndo({ entry: target, storageSnapshot: snapshot });
    } catch (error) {
      logger.error(deleteError, error);
    }
  }, [applyStorage, commitPendingDelete, deleteError, scheduleUndo, storageRef, store]);

  return {
    isLoading,
    entries,
    applyStorage,
    pendingDeletion,
    reload,
    deleteEntry,
    undoDelete,
  };
}
