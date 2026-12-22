import { botIsMember } from './audience';
import {
  chatTitle,
  currentUser,
  isGroupChat,
  isPrivateChat,
  isSubscribed,
  memberOfThisChat,
} from './actors';
import type { BotContext } from './context';
import { resetStep } from './context';
import { presentChatUsers, deliverChatDigest, deliverChatHolidays } from './digest';
import type { TimerAsk } from './mention';
import { mainKeyboard } from './keyboards';
import { forgetDeleteList, replyHere } from './messaging';
import { replyTerm } from './privateProfile';
import { buildActiveRosterMessages, buildAllRosterMessages } from './roster';
import { hasServiceDates } from './serviceUser';
import {
  addChatMember,
  ensureChatPresence,
  findUsersByUsername,
  getChat,
  getUser,
  removeChatMembers,
  upsertUser,
  type ChatRecord,
  type UserRecord,
} from './store';
import * as copy from './texts';
import { MOSCOW_TIME_ZONE, zonedToday } from './time';

const heavyUntil = new Map<number, number>();

async function groupTimeZone(chatId: number): Promise<string> {
  const chat = await getChat(chatId);
  return chat?.timeZone ?? MOSCOW_TIME_ZONE;
}

async function tooSoon(ctx: BotContext, chatId: number): Promise<boolean> {
  const now = Date.now();
  if ((heavyUntil.get(chatId) ?? 0) > now) {
    await replyHere(ctx, copy.groupSlowDown());
    return true;
  }
  for (const [id, until] of heavyUntil) {
    if (until <= now) {
      heavyUntil.delete(id);
    }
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

  let found: UserRecord | undefined;
  if (ask.kind === 'id') {
    found = await getUser(ask.telegramId);
  } else {
    const matches = await findUsersByUsername(ask.username);
    if (matches.length > 1) {
      await replyHere(ctx, copy.groupTimerAmbiguous());
      return undefined;
    }
    found = matches[0];
  }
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
  const timeZone = await groupTimeZone(connected.chatId);
  for (const part of copy.groupNearestEventsMessage(present.users, timeZone)) {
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
  const timeZone = await groupTimeZone(connected.chatId);
  await replyHere(ctx, copy.nearestEventForPersonMessage(target, timeZone), { parse_mode: 'HTML' });
}

export async function showGroupCalendarAll(ctx: BotContext, monthAnchor?: Date): Promise<void> {
  if (await stopIfPrivate(ctx)) {
    return;
  }
  const connected = await requireGroupMember(ctx);
  if (!connected || (await tooSoon(ctx, connected.chatId))) {
    return;
  }
  const present = await presentChatUsers(connected.chatId);
  const users = present?.users ?? [];
  const timeZone = await groupTimeZone(connected.chatId);
  for (const part of copy.groupCalendarMonthMessage(users, timeZone, monthAnchor)) {
    await replyHere(ctx, part, { parse_mode: 'HTML' });
  }
}

export async function replyGroupCalendar(
  ctx: BotContext,
  ask: TimerAsk = { kind: 'self' },
  monthAnchor?: Date,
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
  const timeZone = await groupTimeZone(connected.chatId);
  const today = zonedToday(timeZone);
  const anchor = explicitMonth && monthAnchor ? monthAnchor : today;
  for (const part of copy.calendarMonthForPersonMessage(target, timeZone, anchor)) {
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
  const today = zonedToday(await groupTimeZone(connected.chatId));
  for (const part of build(users, today)) {
    await replyHere(ctx, part, { parse_mode: 'HTML' });
  }
}

export async function showGroupActiveRoster(ctx: BotContext): Promise<void> {
  await showGroupRoster(ctx, buildActiveRosterMessages);
}

export async function showGroupAllRoster(ctx: BotContext): Promise<void> {
  await showGroupRoster(ctx, buildAllRosterMessages);
}

async function replyGroupServiceMessage(
  ctx: BotContext,
  ask: TimerAsk,
  selfText: (user: UserRecord, timeZone: string) => string,
  otherText: (user: UserRecord, timeZone: string) => string,
): Promise<void> {
  const connected = await requireGroupMember(ctx);
  if (!connected) {
    return;
  }
  const target = await resolveTimerTarget(ctx, connected.user, ask);
  if (!target || (await tellIfDatesMissing(ctx, connected.user, target))) {
    return;
  }
  const timeZone = await groupTimeZone(connected.chatId);
  const text =
    target.telegramId === connected.user.telegramId ? selfText(connected.user, timeZone) : otherText(target, timeZone);
  await replyHere(ctx, text, { parse_mode: 'HTML' });
}

export async function replyGroupTerm(ctx: BotContext, ask: TimerAsk = { kind: 'self' }): Promise<void> {
  await replyGroupServiceMessage(
    ctx,
    ask,
    (user, timeZone) => copy.termMessage(user, new Date(), undefined, timeZone),
    (user, timeZone) => copy.groupTermForPerson(user, timeZone),
  );
}

export async function replyGroupWeeks(ctx: BotContext, ask: TimerAsk = { kind: 'self' }): Promise<void> {
  await replyGroupServiceMessage(
    ctx,
    ask,
    (user, timeZone) => copy.weeksMessage(user, new Date(), undefined, timeZone),
    (user, timeZone) => copy.groupWeeksForPerson(user, timeZone),
  );
}

export async function replyGroupMonths(ctx: BotContext, ask: TimerAsk = { kind: 'self' }): Promise<void> {
  await replyGroupServiceMessage(
    ctx,
    ask,
    (user, timeZone) => copy.monthsMessage(user, new Date(), undefined, timeZone),
    (user, timeZone) => copy.groupMonthsForPerson(user, timeZone),
  );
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

async function showPrivateServiceReply(
  ctx: BotContext,
  build: (user: UserRecord) => string,
): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    return;
  }
  const user = await currentUser(ctx);
  if (!user || !hasServiceDates(user)) {
    await replyTerm(ctx, user);
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await ctx.reply(build(user), { reply_markup: mainKeyboard(), parse_mode: 'HTML' });
}

export async function showWeeks(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    await replyGroupWeeks(ctx);
    return;
  }
  await showPrivateServiceReply(ctx, (user) => copy.weeksMessage(user));
}

export async function showMonths(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    await replyGroupMonths(ctx);
    return;
  }
  await showPrivateServiceReply(ctx, (user) => copy.monthsMessage(user));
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

export { handleTimerSettingsText, isTimerSettingsShowPhrase, showListsSettings } from './timerSettings';
