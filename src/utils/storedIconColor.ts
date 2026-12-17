import { normalizeHex } from '@/utils/color';

export function storedIconColor(value: string | undefined): string | undefined {
  if (!value?.trim()) {
    return undefined;
  }
  return normalizeHex(value.trim()) ?? undefined;
}
