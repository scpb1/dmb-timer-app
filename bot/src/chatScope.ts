export function isPrivateChat<T extends { type: string }>(
  chat: T | undefined,
): chat is T & { type: 'private' } {
  return chat?.type === 'private';
}

export function isGroupChat<T extends { type: string }>(
  chat: T | undefined,
): chat is T & { type: 'group' | 'supergroup' } {
  return chat?.type === 'group' || chat?.type === 'supergroup';
}
