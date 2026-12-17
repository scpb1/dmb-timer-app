import { botIsMember } from './audience';
import {
  beginGroupAdminCallback,
  chatTitle,
  currentUser,
  isGroupAdmin,
  isGroupChat,
  isPrivateChat,
  isSubscribed,
  memberOfThisChat,
} from './actors';
import type { BotContext } from './context';
import { resetStep } from './context';
import { presentChatUsers, deliverChatDigest, deliverChatHolidays } from './digest';
import { listHourKeyboard, listsSettingsKeyboard } from './keyboards';
import type { TimerAsk } from './mention';
import { forgetDeleteList, replyHere } from './messaging';
import { replyTerm } from './privateProfile';
import { buildActiveRosterMessages, buildAllRosterMessages } from './roster';
import { hasServiceDates } from './serviceUser';
import {
  addChatMember,
  ensureChat,
  ensureChatPresence,
  findUserByUsername,
  getChat,
  getUser,
  isDigestMode,
  removeChatMembers,
  setChatDigest,
  setChatDigestHour,
  setChatEventsHour,
  upsertUser,
  type ChatRecord,
  type UserRecord,
} from './store';
import * as copy from './texts';
import { moscowCalendarToday, zonedToday } from './time';

const heavyUntil = new Map<number, number>();

async function tooSoon(ctx: BotContext, chatId: number): Promise<boolean> {
  const now = Date.now();
  if ((heavyUntil.get(chatId) ?? 0) > now) {
    await replyHere(ctx, copy.groupSlowDown());
    return true;
  }
  heavyUntil.set(chatId, now + 4_000);
  return false;
}

async function stopIfPrivate(ctx: BotContext): Promise<boolean> {
  if (!isPrivateChat(ctx.chat)) {
    return false;
  }
  await ctx.reply(copy.groupFeatureOnly());
  return true;
}

export async function connectGroupUser(ctx: BotContext): Promise<UserRecord | undefined> {
  if (!ctx.from || !isGroupChat(ctx.chat)) {
    return undefined;
  }

  const subscribed = await isSubscribed(ctx, ctx.from.id);
  if (subscribed === 'later') {
    await replyHere(ctx, copy.subscriptionCheckLater());
    return undefined;
  }
  if (subscribed === 'error') {
    await replyHere(ctx, copy.groupSubscriptionCheckFailed());
    return undefined;
  }
  if (subscribed !== 'yes') {
    await replyHere(ctx, copy.groupNeedSubscription());
    return undefined;
  }

  const existing = await getUser(ctx.from.id);
  if (!existing) {
    await replyHere(ctx, copy.groupNeedPrivate());
    return undefined;
  }

  return await upsertUser({
    telegramId: ctx.from.id,
    username: ctx.from.username ?? null,
    firstName: ctx.from.first_name,
  });
}

async function requireGroupMember(ctx: BotContext): Promise<{ user: UserRecord; chatId: number } | undefined> {
  const user = await connectGroupUser(ctx);
  if (!user || !isGroupChat(ctx.chat)) {
    return undefined;
  }
  return { user, chatId: ctx.chat.id };
}

async function tellIfDatesMissing(ctx: BotContext, sender: UserRecord, target: UserRecord): Promise<boolean> {
  if (hasServiceDates(target)) {
    return false;
  }
  const text = target.telegramId === sender.telegramId ? copy.groupNeedDates() : copy.groupTimerNoDates();
  await replyHere(ctx, text);
  return true;
}

async function resolveTimerTarget(
  ctx: BotContext,
  sender: UserRecord,
  ask: TimerAsk,
): Promise<UserRecord | undefined> {
  if (ask.kind === 'self') {
    return sender;
  }

  const found = ask.kind === 'id' ? await getUser(ask.telegramId) : await findUserByUsername(ask.username);
  if (!found) {
    await replyHere(ctx, copy.groupTimerUnknown());
    return undefined;
  }
  if (found.telegramId === sender.telegramId) {
    return sender;
  }
  const presence = await memberOfThisChat(ctx, found.telegramId);
  if (presence === 'error') {
    await replyHere(ctx, copy.groupTimerMembershipUnknown());
    return undefined;
  }
  if (presence === 'not_in_digest') {
    await replyHere(ctx, copy.groupTimerNotInDigest());
    return undefined;
  }
  if (presence === 'no') {
    await replyHere(ctx, copy.groupTimerNotInChat());
    return undefined;
  }
  return found;
}

export async function registerGroupMember(ctx: BotContext): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected) {
    return;
  }
  const chatBefore = await getChat(connected.chatId);
  const wasRegistered = chatBefore?.memberIds.includes(connected.user.telegramId) ?? false;
  await addChatMember(connected.chatId, chatTitle(ctx), connected.user.telegramId);
  if (wasRegistered) {
    await replyHere(ctx, copy.groupAlreadyInDigest());
    return;
  }
  await replyHere(ctx, copy.groupJoinedDigest(connected.user));
}

async function replyDigestSaved(ctx: BotContext, chat: ChatRecord): Promise<void> {
  await ctx.reply(
    copy.digestSaved(chat.mode, copy.digestIntervalPhrase(chat.mode, chat.customDays), chat.digestHour),
  );
}

interface HourCommand {
  withHour: RegExp;
  bare: RegExp;
  keyboard: 'digest_hour' | 'events_hour';
  readHour: (chat: ChatRecord) => number;
  saveHour: (chatId: number, title: string, hour: number) => Promise<ChatRecord>;
  saved: (hour: number) => string;
  settings: (hour: number) => string;
}

const DMB_HOUR: HourCommand = {
  withHour: /^(?:dmb|list_dmb)\s+(\d{1,2})$/i,
  bare: /^(?:dmb|list_dmb)$/i,
  keyboard: 'digest_hour',
  readHour: (chat) => chat.digestHour,
  saveHour: setChatDigestHour,
  saved: copy.listDmbHourSaved,
  settings: copy.listDmbHourSettingsText,
};

const EVENTS_HOUR: HourCommand = {
  withHour: /^(?:events|list_events)\s+(\d{1,2})$/i,
  bare: /^(?:events|list_events)$/i,
  keyboard: 'events_hour',
  readHour: (chat) => chat.eventsHour,
  saveHour: setChatEventsHour,
  saved: copy.listEventsHourSaved,
  settings: copy.listEventsHourSettingsText,
};

async function tryHourCommand(
  ctx: BotContext,
  chatId: number,
  title: string,
  trimmed: string,
  spec: HourCommand,
): Promise<boolean> {
  const matched = spec.withHour.exec(trimmed);
  if (matched) {
    const hour = Number(matched[1]);
    if (hour > 23) {
      await ctx.reply(copy.listHourCustomHint());
      return true;
    }
    const chat = await spec.saveHour(chatId, title, hour);
    await ctx.reply(spec.saved(spec.readHour(chat)));
    return true;
  }
  if (!spec.bare.test(trimmed)) {
    return false;
  }
  const chat = await ensureChat(chatId, title);
  await ctx.reply(spec.settings(spec.readHour(chat)), {
    parse_mode: 'HTML',
    reply_markup: listHourKeyboard(spec.keyboard, spec.readHour(chat)),
  });
  return true;
}

export async function showListsSettings(ctx: BotContext, raw = ''): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  if (!isGroupChat(ctx.chat)) {
    return;
  }
  if (!(await isGroupAdmin(ctx))) {
    await ctx.reply(copy.digestAdminsOnly(), { parse_mode: 'HTML' });
    return;
  }

  const title = chatTitle(ctx);
  const chatId = ctx.chat.id;
  const trimmed = raw.trim();
  const lower = trimmed.toLocaleLowerCase('ru');

  if (await tryHourCommand(ctx, chatId, title, trimmed, DMB_HOUR)) {
    return;
  }
  if (await tryHourCommand(ctx, chatId, title, trimmed, EVENTS_HOUR)) {
    return;
  }

  if (lower === 'никогда') {
    await replyDigestSaved(ctx, await setChatDigest(chatId, title, 'never'));
    return;
  }
  if (/^\d+$/.test(trimmed)) {
    const days = Number(trimmed);
    if (days > 365) {
      await ctx.reply(copy.digestCustomHint());
      return;
    }
    if (days === 0) {
      await replyDigestSaved(ctx, await setChatDigest(chatId, title, 'never'));
      return;
    }
    await replyDigestSaved(ctx, await setChatDigest(chatId, title, 'custom', days));
    return;
  }

  const chat = await ensureChat(chatId, title);
  await ctx.reply(
    copy.listsSettingsText(
      chat.mode,
      copy.digestIntervalPhrase(chat.mode, chat.customDays),
      chat.digestHour,
      chat.eventsHour,
    ),
    {
      parse_mode: 'HTML',
      reply_markup: listsSettingsKeyboard(),
    },
  );
}

export async function showGroupNearestAll(ctx: BotContext): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected || (await tooSoon(ctx, connected.chatId))) {
    return;
  }
  const present = await presentChatUsers(connected.chatId);
  if (!present) {
    await replyHere(ctx, copy.groupNoNearestEvent(), { parse_mode: 'HTML' });
    return;
  }
  for (const part of copy.groupNearestEventsMessage(present.users)) {
    await replyHere(ctx, part, { parse_mode: 'HTML' });
  }
}

export async function replyGroupNearest(ctx: BotContext, ask: TimerAsk = { kind: 'self' }): Promise<void> {
  const connected = await requireGroupMember(ctx);
  if (!connected) {
    return;
  }
  const target = await resolveTimerTarget(ctx, connected.user, ask);
  if (!target || (await tellIfDatesMissing(ctx, connected.user, target))) {
    return;
  }
  await replyHere(ctx, copy.nearestEventForPersonMessage(target), { parse_mode: 'HTML' });
}

export async function showGroupCalendarAll(ctx: BotContext, monthAnchor = moscowCalendarToday()): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected || (await tooSoon(ctx, connected.chatId))) {
    return;
  }
  const present = await presentChatUsers(connected.chatId);
  const users = present?.users ?? [];
  const today = moscowCalendarToday();
  for (const part of copy.groupCalendarMonthMessage(users, today, monthAnchor)) {
    await replyHere(ctx, part, { parse_mode: 'HTML' });
  }
}

export async function replyGroupCalendar(
  ctx: BotContext,
  ask: TimerAsk = { kind: 'self' },
  monthAnchor = moscowCalendarToday(),
  explicitMonth = false,
): Promise<void> {
  const connected = await requireGroupMember(ctx);
  if (!connected) {
    return;
  }
  const target = await resolveTimerTarget(ctx, connected.user, ask);
  if (!target || (await tellIfDatesMissing(ctx, connected.user, target))) {
    return;
  }
  const today = zonedToday(target.timeZone);
  const anchor = explicitMonth ? monthAnchor : today;
  for (const part of copy.calendarMonthForPersonMessage(target, today, anchor)) {
    await replyHere(ctx, part, { parse_mode: 'HTML' });
  }
}

export async function leaveGroupDigest(ctx: BotContext): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected) {
    return;
  }
  const chat = await getChat(connected.chatId);
  if (!chat?.memberIds.includes(connected.user.telegramId)) {
    await replyHere(ctx, copy.groupNotInDigest());
    return;
  }
  await removeChatMembers(connected.chatId, [connected.user.telegramId]);
  await replyHere(ctx, copy.groupLeftDigest(connected.user));
}

export async function showGroupSummary(ctx: BotContext): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected || (await tooSoon(ctx, connected.chatId))) {
    return;
  }
  try {
    await deliverChatDigest(ctx.api, connected.chatId, ctx.msg?.message_id);
  } catch (error) {
    console.error('Сводка по команде не отправилась', error);
    await replyHere(ctx, 'Не получилось отправить. Попробуй ещё раз чуть позже');
  }
}

export async function showGroupHolidays(ctx: BotContext): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected || (await tooSoon(ctx, connected.chatId))) {
    return;
  }
  try {
    await deliverChatHolidays(ctx.api, connected.chatId, ctx.msg?.message_id, true);
  } catch (error) {
    console.error('События по команде не отправились', error);
    await replyHere(ctx, 'Не получилось отправить. Попробуй ещё раз чуть позже');
  }
}

async function showGroupRoster(ctx: BotContext, build: typeof buildActiveRosterMessages): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected || (await tooSoon(ctx, connected.chatId))) {
    return;
  }
  const present = await presentChatUsers(connected.chatId);
  const users = present?.users ?? [];
  for (const part of build(users)) {
    await replyHere(ctx, part, { parse_mode: 'HTML' });
  }
}

export async function showGroupActiveRoster(ctx: BotContext): Promise<void> {
  await showGroupRoster(ctx, buildActiveRosterMessages);
}

export async function showGroupAllRoster(ctx: BotContext): Promise<void> {
  await showGroupRoster(ctx, buildAllRosterMessages);
}

export async function replyGroupTerm(ctx: BotContext, ask: TimerAsk = { kind: 'self' }): Promise<void> {
  const connected = await requireGroupMember(ctx);
  if (!connected) {
    return;
  }
  const target = await resolveTimerTarget(ctx, connected.user, ask);
  if (!target || (await tellIfDatesMissing(ctx, connected.user, target))) {
    return;
  }
  const text =
    target.telegramId === connected.user.telegramId
      ? copy.termMessage(connected.user)
      : copy.groupTermForPerson(target);
  await replyHere(ctx, text, { parse_mode: 'HTML' });
}

export async function showTerm(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    await replyGroupTerm(ctx);
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await replyTerm(ctx, await currentUser(ctx));
}

function hourFromCallback(raw: string): number | undefined {
  const hour = Number(raw);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) {
    return undefined;
  }
  return hour;
}

export async function onDigestMode(ctx: BotContext, mode: string): Promise<void> {
  const gate = await beginGroupAdminCallback(ctx);
  if (!gate) {
    return;
  }
  if (!isDigestMode(mode)) {
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
  if (mode === 'custom') {
    await ctx.reply(copy.digestCustomHint());
    return;
  }
  const chat = await setChatDigest(gate.chatId, gate.title, mode);
  await replyDigestSaved(ctx, chat);
}

export async function onDigestHour(ctx: BotContext, raw: string): Promise<void> {
  const gate = await beginGroupAdminCallback(ctx);
  if (!gate) {
    return;
  }
  const hour = hourFromCallback(raw);
  if (hour === undefined) {
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
  const chat = await setChatDigestHour(gate.chatId, gate.title, hour);
  await ctx.reply(copy.listDmbHourSaved(chat.digestHour));
}

export async function onListsSettingsAction(ctx: BotContext, action: string): Promise<void> {
  const gate = await beginGroupAdminCallback(ctx);
  if (!gate) {
    return;
  }
  await ctx.answerCallbackQuery();
  const chat = await ensureChat(gate.chatId, gate.title);
  if (action === 'dmb_hour') {
    await ctx.reply(copy.listDmbHourSettingsText(chat.digestHour), {
      parse_mode: 'HTML',
      reply_markup: listHourKeyboard('digest_hour', chat.digestHour),
    });
    return;
  }
  if (action === 'events_hour') {
    await ctx.reply(copy.listEventsHourSettingsText(chat.eventsHour), {
      parse_mode: 'HTML',
      reply_markup: listHourKeyboard('events_hour', chat.eventsHour),
    });
  }
}

export async function onEventsHour(ctx: BotContext, raw: string): Promise<void> {
  const gate = await beginGroupAdminCallback(ctx);
  if (!gate) {
    return;
  }
  const hour = hourFromCallback(raw);
  if (hour === undefined) {
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
  const chat = await setChatEventsHour(gate.chatId, gate.title, hour);
  await ctx.reply(copy.listEventsHourSaved(chat.eventsHour));
}

export async function onMyChatMember(ctx: BotContext): Promise<void> {
  const membership = ctx.myChatMember;
  if (!membership || !isGroupChat(ctx.chat)) {
    return;
  }
  const present = botIsMember(membership.new_chat_member);
  await ensureChatPresence(ctx.chat.id, chatTitle(ctx), present);
  if (!present) {
    return;
  }
  const previous = membership.old_chat_member.status;
  if (previous === 'left' || previous === 'kicked') {
    await ctx.reply(copy.groupHello(), { parse_mode: 'HTML' });
  }
}

export async function onChatMember(ctx: BotContext): Promise<void> {
  const membership = ctx.chatMember;
  if (!membership || !isGroupChat(ctx.chat)) {
    return;
  }
  const member = membership.new_chat_member;
  if (member.user.is_bot || botIsMember(member)) {
    return;
  }
  await removeChatMembers(ctx.chat.id, [member.user.id]);
}
