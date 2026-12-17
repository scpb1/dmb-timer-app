import { SERVICE_TIMER_ID, type CustomTimerRecord } from '@/types/timer';

import type { WebStorage } from '../storage/schema';
import { ensureFullStorageFields } from '../storage/fullStorage';

export interface ResolvedTimer {
  id: string;
  kind: 'service' | 'custom';
  name: string;
  startIso: string;
  endIso: string;
}

export function resolveActiveTimer(storage: WebStorage): ResolvedTimer {
  const full = ensureFullStorageFields(storage);
  const activeId = full.activeTimerId ?? SERVICE_TIMER_ID;

  if (activeId === SERVICE_TIMER_ID) {
    return {
      id: SERVICE_TIMER_ID,
      kind: 'service',
      name: full.partnerName.trim() || 'Служба',
      startIso: full.enlistmentDate!,
      endIso: full.demobilizationDate!,
    };
  }

  const custom = full.customTimers?.find((t) => t.id === activeId);
  if (custom) {
    return {
      id: custom.id,
      kind: 'custom',
      name: custom.name,
      startIso: custom.startDate,
      endIso: custom.endDate,
    };
  }

  return {
    id: SERVICE_TIMER_ID,
    kind: 'service',
    name: full.partnerName.trim() || 'Служба',
    startIso: full.enlistmentDate!,
    endIso: full.demobilizationDate!,
  };
}

export function newCustomTimerId(): string {
  return `custom-${Date.now().toString(36)}`;
}

export function createCustomTimer(name: string, startIso: string, endIso: string): CustomTimerRecord {
  return {
    id: newCustomTimerId(),
    name: name.trim() || 'Свой таймер',
    startDate: startIso,
    endDate: endIso,
  };
}