import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { AUTO_LOCK_TIMEOUT_MS } from '@/constants';

type Listener = (unlocked: boolean) => void;
type FlushHandler = () => Promise<boolean>;

let unlocked = false;
let lockTimer: ReturnType<typeof setTimeout> | null = null;
let flushHandler: FlushHandler | null = null;
let locking = false;
const listeners = new Set<Listener>();
let appStateBound = false;

function emit(): void {
  listeners.forEach((listener) => listener(unlocked));
}

function clearLockTimer(): void {
  if (lockTimer) {
    clearTimeout(lockTimer);
    lockTimer = null;
  }
}

async function lockAfterFlush(): Promise<void> {
  if (!unlocked || locking) {
    return;
  }

  locking = true;
  try {
    if (flushHandler) {
      const saved = await flushHandler();
      if (!saved) {
        scheduleLock();
        return;
      }
    }
    if (!unlocked) {
      return;
    }
    unlocked = false;
    emit();
  } finally {
    locking = false;
  }
}

function scheduleLock(): void {
  clearLockTimer();
  lockTimer = setTimeout(() => {
    lockTimer = null;
    void lockAfterFlush();
  }, AUTO_LOCK_TIMEOUT_MS);
}

export function isDiarySessionUnlocked(): boolean {
  return unlocked;
}

/** Редактор личного дневника регистрирует сохранение перед автоблокировкой. */
export function registerDiaryEditorFlush(handler: FlushHandler | null): void {
  flushHandler = handler;
}

/** Открывает личный дневник до таймаута или ухода приложения в фон. */
export function unlockDiarySession(): void {
  unlocked = true;
  scheduleLock();
  emit();
}

/** Продлевает таймаут, пока человек пишет или листает открытый дневник. */
export function touchDiarySession(): void {
  if (!unlocked) {
    return;
  }
  scheduleLock();
}

export function lockDiarySession(): void {
  clearLockTimer();
  if (!unlocked) {
    return;
  }
  unlocked = false;
  emit();
}

export function useDiarySessionUnlocked(): boolean {
  return useSyncExternalStore(subscribeDiarySession, isDiarySessionUnlocked, () => false);
}

export function subscribeDiarySession(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function onAppState(next: AppStateStatus): void {
  if (next === 'inactive' || next === 'background') {
    void lockAfterFlush();
  }
}

function bindAppState(): void {
  if (appStateBound || typeof AppState?.addEventListener !== 'function') {
    return;
  }
  AppState.addEventListener('change', onAppState);
  appStateBound = true;
}

bindAppState();
