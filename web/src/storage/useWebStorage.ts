import { useCallback, useEffect, useState } from 'react';

import {
  createDefaultStorage,
  parseStorage,
  serializeStorage,
  STORAGE_KEY,
  type WebStorage,
} from './schema';

function readStorage(): WebStorage {
  try {
    return parseStorage(localStorage.getItem(STORAGE_KEY));
  } catch {
    return createDefaultStorage();
  }
}

export function useWebStorage() {
  const [storage, setStorage] = useState<WebStorage>(() => readStorage());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeStorage(storage));
    } catch {
      // private mode / quota
    }
  }, [storage]);

  const patch = useCallback((next: Partial<WebStorage> | ((prev: WebStorage) => WebStorage)) => {
    setStorage((prev) => (typeof next === 'function' ? next(prev) : { ...prev, ...next }));
  }, []);

  return { storage, patch, setStorage };
}