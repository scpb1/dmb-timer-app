import { buildServicePicture, type ServicePicture } from '@/utils/serviceRituals';

import { useNow } from './useNow';
import { parseStoredDate } from '../storage/dates';
import type { WebStorage } from '../storage/schema';

export function useServicePicture(storage: WebStorage): ServicePicture | null {
  const now = useNow(30_000);
  if (!storage.enlistmentDate || !storage.demobilizationDate) {
    return null;
  }
  return buildServicePicture(
    parseStoredDate(storage.enlistmentDate),
    parseStoredDate(storage.demobilizationDate),
    now,
  );
}
