import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';

export function cropFileName(cacheKey: string): string {
  return `crop-${bytesToHex(sha256(cacheKey))}.jpg`;
}
