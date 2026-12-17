import type { Api } from 'grammy';

import { pacedGetChatMember } from './apiQueue';
import { isChatAccessGone, supergroupMigrateId } from './grammyErrors';
import { listChats, loadAudience, migrateChatId, setChatPresent, type AudienceSnapshot } from './store';

export interface ChatSyncResult extends AudienceSnapshot {
  /** Беседы, которые не удалось спросить у Telegram. Флаг bot_present у них не менялся. */
  unknown: number;
}

export function botIsMember(member: { status: string; is_member?: boolean }): boolean {
  if (member.status === 'creator' || member.status === 'administrator' || member.status === 'member') {
    return true;
  }
  return member.status === 'restricted' && member.is_member === true;
}

async function membershipOf(api: Api, chatId: number, botId: number): Promise<boolean> {
  const member = await pacedGetChatMember(api, chatId, botId);
  return botIsMember(member);
}

/**
 * Telegram не отдаёт список всех бесед бота.
 * Здесь проверяются только те, что уже есть в базе.
 */
export async function syncJoinedChats(api: Api): Promise<ChatSyncResult> {
  const me = await api.getMe();
  const chats = await listChats();
  let unknown = 0;

  for (const chat of chats) {
    try {
      const here = await membershipOf(api, chat.chatId, me.id);
      await setChatPresent(chat.chatId, here);
    } catch (error) {
      const nextId = supergroupMigrateId(error);
      if (nextId !== null) {
        await migrateChatId(chat.chatId, nextId);
        try {
          const here = await membershipOf(api, nextId, me.id);
          await setChatPresent(nextId, here);
        } catch (migratedError) {
          if (isChatAccessGone(migratedError)) {
            await setChatPresent(nextId, false);
          } else {
            unknown += 1;
            console.error(`Не проверила супергруппу ${nextId}`, migratedError);
          }
        }
        continue;
      }
      if (isChatAccessGone(error)) {
        await setChatPresent(chat.chatId, false);
        continue;
      }
      unknown += 1;
      console.error(`Не проверила, в чате ли бот ${chat.chatId}`, error);
    }
  }

  const snapshot = await loadAudience();
  return { ...snapshot, unknown };
}
