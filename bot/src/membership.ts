import type { Api } from 'grammy';

import { botIsMember } from './audience';
import { pacedGetChatMember } from './apiQueue';
import { isChatAccessGone, isUserMissing } from './grammyErrors';
import { sleep } from './sleep';
import { listChats, removeChatMembers, setChatPresent } from './store';

const RECHECK_MS = 12 * 60 * 60 * 1000;
const IDLE_MS = 30_000;
const SOFT_FAIL_MS = 15 * 60 * 1000;

const checkedAt = new Map<string, number>();
const BOT_RECHECK_MS = 3 * 60 * 60 * 1000;

let stopRequested = false;
let stopped = false;
let nextBotRecheck = Date.now() + BOT_RECHECK_MS;
let dueQueue: { chatId: number; telegramId: number }[] = [];

function slotKey(chatId: number, telegramId: number): string {
  return `${chatId}:${telegramId}`;
}

/**
 * Состав сверяется в фоне, не чаще раза в 12 часов на человека и не пачкой.
 * Сводка и «ддд» читают уже сохранённый список и не ждут эти запросы.
 */
export function startMembershipSweep(api: Api): void {
  stopRequested = false;
  stopped = false;
  void loop(api);
}

export async function stopMembershipSweep(): Promise<void> {
  stopRequested = true;
  const deadline = Date.now() + 20_000;
  while (!stopped && Date.now() < deadline) {
    await sleep(100);
  }
}

async function pause(ms: number): Promise<void> {
  const step = 250;
  let left = ms;
  while (left > 0 && !stopRequested) {
    await sleep(Math.min(step, left));
    left -= step;
  }
}

async function loop(api: Api): Promise<void> {
  while (!stopRequested) {
    try {
      await recheckAbsentBot(api);
      const idle = await checkOne(api);
      if (idle) {
        await pause(IDLE_MS);
      }
    } catch (error) {
      console.error('Проверка состава бесед', error);
      await pause(5_000);
    }
  }
  stopped = true;
}

async function recheckAbsentBot(api: Api): Promise<void> {
  if (Date.now() < nextBotRecheck) {
    return;
  }
  nextBotRecheck = Date.now() + BOT_RECHECK_MS;
  const chats = await listChats();
  const absent = chats.filter((chat) => !chat.botPresent);
  if (absent.length === 0) {
    return;
  }
  const me = await api.getMe();
  for (const chat of absent) {
    if (stopRequested) {
      return;
    }
    try {
      const member = await pacedGetChatMember(api, chat.chatId, me.id);
      if (botIsMember(member)) {
        await setChatPresent(chat.chatId, true);
        console.log(`Бот снова в беседе ${chat.chatId}`);
      }
    } catch (error) {
      if (!isChatAccessGone(error)) {
        console.error(`Не перепроверила выход из беседы ${chat.chatId}`, error);
      }
    }
  }
}

async function refillQueue(): Promise<boolean> {
  const chats = await listChats();
  const now = Date.now();
  dueQueue = [];
  for (const chat of chats) {
    if (!chat.botPresent) {
      continue;
    }
    for (const telegramId of chat.memberIds) {
      const at = checkedAt.get(slotKey(chat.chatId, telegramId)) ?? 0;
      if (now - at >= RECHECK_MS) {
        dueQueue.push({ chatId: chat.chatId, telegramId });
      }
    }
  }
  return dueQueue.length === 0;
}

async function checkOne(api: Api): Promise<boolean> {
  if (dueQueue.length === 0) {
    const idle = await refillQueue();
    if (idle) {
      return true;
    }
  }

  const item = dueQueue.shift();
  if (!item) {
    return true;
  }
  const slot = slotKey(item.chatId, item.telegramId);
  try {
    const member = await pacedGetChatMember(api, item.chatId, item.telegramId);
    checkedAt.set(slot, Date.now());
    if (!botIsMember(member)) {
      checkedAt.delete(slot);
      await removeChatMembers(item.chatId, [item.telegramId]);
    }
  } catch (error) {
    if (isChatAccessGone(error)) {
      checkedAt.set(slot, Date.now());
      await setChatPresent(item.chatId, false);
      return false;
    }
    if (isUserMissing(error)) {
      checkedAt.delete(slot);
      await removeChatMembers(item.chatId, [item.telegramId]);
      return false;
    }
    console.error(`Не проверила, в чате ли ${item.telegramId}`, error);
    checkedAt.set(slot, Date.now() - RECHECK_MS + SOFT_FAIL_MS);
  }
  return false;
}
