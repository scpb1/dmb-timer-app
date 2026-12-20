import { GrammyError, type NextFunction } from 'grammy';

import { retryAfterSec } from './apiQueue';
import { botIsMember } from './audience';
import { isGroupChat, isPrivateChat } from './chatScope';
import { channelChatId, config } from './config';
import type { BotContext } from './context';
import { isUserNotInChat } from './grammyErrors';
import { subscribeKeyboard } from './keyboards';
import { liveSignal } from './liveCall';
import {
  addPendingFeedback,
  deletePendingFeedback,
  getChat,
  getUser,
  listPendingFeedback,
  loadAudience,
  upsertUser,
  type PendingFeedback,
  type UserRecord,
} from './store';
import * as copy from './texts';

export { isGroupChat, isPrivateChat };

export interface GroupAdminCall {
  title: string;
  chatId: number;
}

export async function currentUser(ctx: BotContext): Promise<UserRecord | undefined> {
  return ctx.from ? await getUser(ctx.from.id) : undefined;
}

export async function girlName(ctx: BotContext): Promise<string> {
  const user = await currentUser(ctx);
  return user?.userName?.trim() ?? '';
}

export async function touchUser(ctx: BotContext): Promise<UserRecord | undefined> {
  if (!ctx.from) {
    return undefined;
  }
  return await upsertUser({
    telegramId: ctx.from.id,
    username: ctx.from.username ?? null,
    firstName: ctx.from.first_name,
  });
}

export function chatTitle(ctx: BotContext): string {
  if (ctx.chat && 'title' in ctx.chat) {
    return ctx.chat.title ?? '';
  }
  return '';
}

const SUBSCRIPTION_CACHE_MS = 15 * 60 * 1000;
const subscriptionCache = new Map<number, { at: number; value: 'yes' | 'no' }>();

export async function isSubscribed(ctx: BotContext, userId: number): Promise<'yes' | 'no' | 'error' | 'later'> {
  if (!config.subscriptionRequired) {
    return 'yes';
  }
  const cached = subscriptionCache.get(userId);
  if (cached && Date.now() - cached.at < SUBSCRIPTION_CACHE_MS) {
    return cached.value;
  }
  try {
    const member = await ctx.api.getChatMember(channelChatId, userId, liveSignal());
    const value = botIsMember(member) ? 'yes' : 'no';
    subscriptionCache.set(userId, { at: Date.now(), value });
    return value;
  } catch (error) {
    if (retryAfterSec(error) !== null) {
      console.error('Telegram ограничил проверку подписки');
      return 'later';
    }
    const description = error instanceof GrammyError ? error.description : String(error);
    console.error('Не удалось проверить подписку. Бот должен быть администратором канала.', description);
    return 'error';
  }
}

export async function isOwner(ctx: BotContext): Promise<boolean> {
  const from = ctx.from;
  if (!from || from.is_bot || config.adminChatId === undefined) {
    return false;
  }
  return from.id === config.adminChatId;
}

async function sendFeedbackMessage(ctx: BotContext, chatId: number, feedback: PendingFeedback): Promise<void> {
  await ctx.api.sendMessage(chatId, copy.formatFeedbackForAdmin(feedback), {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  });
}

export async function rememberPerson(ctx: BotContext): Promise<void> {
  const from = ctx.from;
  if (!from || from.is_bot) {
    return;
  }
  const inPrivate = ctx.chat?.type === 'private';
  if (!inPrivate && !ctx.hasCommand('start')) {
    return;
  }
  try {
    await upsertUser({
      telegramId: from.id,
      username: from.username ?? null,
      firstName: from.first_name,
    });
  } catch (error) {
    console.error(`Не записала пользователя ${from.id}`, error);
  }
}

let adminSendTail: Promise<void> = Promise.resolve();

function withAdminSend(task: () => Promise<void>): Promise<void> {
  const run = adminSendTail.then(task, task);
  adminSendTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function rememberAdmin(ctx: BotContext): Promise<void> {
  const from = ctx.from;
  if (!from || from.is_bot || config.adminChatId === undefined || from.id !== config.adminChatId) {
    return;
  }
  if (ctx.chat?.type !== 'private') {
    return;
  }
  await withAdminSend(async () => {
    const pending = await listPendingFeedback();
    for (const item of pending) {
      try {
        await sendFeedbackMessage(ctx, config.adminChatId as number, item);
        await deletePendingFeedback(item.id);
      } catch (error) {
        console.error('Не удалось дослать отзыв админу', error);
      }
    }
  });
}

export async function deliverFeedback(ctx: BotContext, feedback: PendingFeedback): Promise<'sent' | 'queued'> {
  const adminId = config.adminChatId;
  if (adminId === undefined) {
    await addPendingFeedback(feedback);
    console.warn('ADMIN_CHAT_ID не задан, отзыв лежит в очереди');
    return 'queued';
  }

  try {
    await withAdminSend(async () => {
      await sendFeedbackMessage(ctx, adminId, feedback);
    });
    return 'sent';
  } catch (error) {
    console.error('Не удалось отправить отзыв админу', error);
    await addPendingFeedback(feedback);
    return 'queued';
  }
}

const BOT_CREATOR_USERNAME = 'imklvcva';

export function isBotCreator(ctx: BotContext): boolean {
  const from = ctx.from;
  if (!from || from.is_bot) {
    return false;
  }
  if (config.adminChatId !== undefined && from.id === config.adminChatId) {
    return true;
  }
  return (from.username?.toLocaleLowerCase('en') ?? '') === BOT_CREATOR_USERNAME;
}

export async function isGroupAdmin(ctx: BotContext): Promise<boolean> {
  if (!ctx.from || !isGroupChat(ctx.chat)) {
    return false;
  }
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, ctx.from.id, liveSignal());
    return member.status === 'creator' || member.status === 'administrator';
  } catch (error) {
    console.error('Не проверила права в беседе', error);
    return false;
  }
}

/** Правила сводок и списков в беседе – админы чата или создатель бота */
export async function canManageChatRules(ctx: BotContext): Promise<boolean> {
  if (!ctx.from || !isGroupChat(ctx.chat)) {
    return false;
  }
  if (isBotCreator(ctx)) {
    return true;
  }
  return isGroupAdmin(ctx);
}

export async function memberOfThisChat(
  ctx: BotContext,
  telegramId: number,
): Promise<'yes' | 'no' | 'not_in_digest' | 'error'> {
  if (!ctx.chat) {
    return 'error';
  }
  const chat = await getChat(ctx.chat.id);
  if (!chat?.memberIds.includes(telegramId)) {
    return 'not_in_digest';
  }
  try {
    const member = await ctx.api.getChatMember(ctx.chat.id, telegramId, liveSignal());
    return botIsMember(member) ? 'yes' : 'no';
  } catch (error) {
    if (isUserNotInChat(error)) {
      return 'no';
    }
    console.error(`Не проверила, в чате ли ${telegramId}`, error);
    return 'error';
  }
}

export async function takePrivateCallback(ctx: BotContext): Promise<boolean> {
  await ctx.answerCallbackQuery();
  return isPrivateChat(ctx.chat);
}

export async function beginGroupAdminCallback(ctx: BotContext): Promise<GroupAdminCall | undefined> {
  if (!isGroupChat(ctx.chat)) {
    await ctx.answerCallbackQuery();
    return undefined;
  }
  if (!(await canManageChatRules(ctx))) {
    await ctx.answerCallbackQuery({ text: copy.digestAdminsOnlyAlert(), show_alert: true });
    return undefined;
  }
  return { title: chatTitle(ctx), chatId: ctx.chat.id };
}

export async function guardPrivateSubscription(ctx: BotContext, next: NextFunction): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    await next();
    return;
  }
  if (ctx.hasCommand('start') || ctx.callbackQuery?.data === 'check_sub') {
    await next();
    return;
  }
  if (!ctx.from) {
    return;
  }

  const subscribed = await isSubscribed(ctx, ctx.from.id);
  if (subscribed === 'later') {
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery();
    }
    await ctx.reply(copy.subscriptionCheckLater(await girlName(ctx)));
    return;
  }
  if (subscribed === 'error') {
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery();
    }
    await ctx.reply(copy.subscriptionCheckNeedsAdmin(await girlName(ctx)));
    return;
  }
  if (subscribed === 'no') {
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery({ text: 'Сначала подписка на канал', show_alert: true });
    }
    await ctx.reply(copy.needSubscription(await girlName(ctx)), { reply_markup: subscribeKeyboard() });
    return;
  }

  await next();
}

export async function replyAudienceCount(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat) || !(await isOwner(ctx))) {
    return;
  }
  try {
    const snapshot = await loadAudience();
    for (const text of copy.audienceMessages(snapshot)) {
      await ctx.reply(text);
    }
  } catch (error) {
    console.error('Не посчитала аудиторию', error);
    await ctx.reply('Не получилось посчитать. Попробуй ещё раз чуть позже');
  }
}
