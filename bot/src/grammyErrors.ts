import { GrammyError } from 'grammy';

const USER_MISSING_FRAGMENTS = ['user not found', 'participant_id_invalid', 'member not found'] as const;

const CHAT_ACCESS_GONE_FRAGMENTS = [
  'chat not found',
  'kicked',
  'not a member',
  'peer_id_invalid',
  'group chat was deleted',
] as const;

const DELIVERY_CHAT_GONE_FRAGMENTS = ['chat not found', 'kicked', 'not a member'] as const;

function includesFragment(text: string, fragments: readonly string[]): boolean {
  return fragments.some((fragment) => text.includes(fragment));
}

export function errorDescription(error: unknown): string {
  if (error instanceof GrammyError) {
    return error.description.toLowerCase();
  }
  return String(error).toLowerCase();
}

export function isUserMissing(error: unknown): boolean {
  if (!(error instanceof GrammyError)) {
    return false;
  }
  return includesFragment(error.description.toLowerCase(), USER_MISSING_FRAGMENTS);
}

export function isUserNotInChat(error: unknown): boolean {
  return includesFragment(errorDescription(error), USER_MISSING_FRAGMENTS);
}

function isDescribedGone(error: unknown, fragments: readonly string[]): boolean {
  if (!(error instanceof GrammyError)) {
    return false;
  }
  return includesFragment(error.description.toLowerCase(), fragments);
}

export function isChatAccessGone(error: unknown): boolean {
  return isDescribedGone(error, CHAT_ACCESS_GONE_FRAGMENTS);
}

export function isDeliveryChatGone(error: unknown): boolean {
  return isDescribedGone(error, DELIVERY_CHAT_GONE_FRAGMENTS);
}

export function supergroupMigrateId(error: unknown): number | null {
  if (!(error instanceof GrammyError)) {
    return null;
  }
  if (!error.description.toLowerCase().includes('upgraded to a supergroup')) {
    return null;
  }
  const id = error.parameters.migrate_to_chat_id;
  return typeof id === 'number' ? id : null;
}
