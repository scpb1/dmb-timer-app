import { addDays } from 'date-fns';
import { InlineKeyboard, Keyboard } from 'grammy';

import {
  currentUser,
  deliverFeedback,
  girlName,
  isPrivateChat,
  isSubscribed,
  takePrivateCallback,
  touchUser,
} from './actors';
import type { BotContext, TimezoneSource } from './context';
import { displayName, needsNames, resetStep } from './context';
import {
  demobilizationKeyboard,
  feedbackKindKeyboard,
  mainKeyboard,
  settingsBackKeyboard,
  settingsDeleteConfirmKeyboard,
  settingsKeyboard,
  subscribeKeyboard,
  timezoneKeyboard,
} from './keyboards';
import { forgetDeleteList } from './messaging';
import { catalogIdFromStartPayload } from './events';
import { addKnownEventById, replyEventsOutsideSpan } from './privateEvents';
import { fromIsoDay, parseFullDate, serviceSpanAllowed, toIsoDay } from './progress';
import { hasServiceDates } from './serviceUser';
import { clearUserData, isFeedbackKind, saveUser, updateUser, type UserRecord } from './store';
import * as copy from './texts';
import { BTN } from './texts';
import { isKnownTimeZone } from './time';

export async function promptServiceDates(ctx: BotContext): Promise<void> {
  ctx.session.step = 'service_dates';
  await ctx.reply(copy.askServiceDates(await girlName(ctx)), {
    parse_mode: 'HTML',
    reply_markup: settingsBackKeyboard(),
  });
}

export async function promptTimezone(ctx: BotContext, source: TimezoneSource): Promise<void> {
  ctx.session.step = 'timezone';
  ctx.session.timezoneSource = source;
  const user = await currentUser(ctx);
  const selected = source === 'settings' ? user?.timeZone : undefined;
  const text =
    source === 'settings' && user ? copy.askTimezoneSettings(user) : copy.askTimezone(await girlName(ctx));
  await ctx.reply(text, { reply_markup: timezoneKeyboard(selected) });
}

export async function promptNames(ctx: BotContext): Promise<void> {
  ctx.session.step = 'names';
  await ctx.reply(copy.askNames(await girlName(ctx)), {
    parse_mode: 'HTML',
    reply_markup: settingsBackKeyboard(),
  });
}

export async function replyTerm(
  ctx: BotContext,
  user: UserRecord | undefined,
  replyMarkup: Keyboard | InlineKeyboard = mainKeyboard(),
): Promise<void> {
  if (!hasServiceDates(user)) {
    ctx.session.step = 'enlistment';
    ctx.session.pendingEnlistment = undefined;
    await ctx.reply(copy.askEnlistment(await girlName(ctx)), { reply_markup: mainKeyboard() });
    return;
  }
  await ctx.reply(copy.termMessage(user), {
    reply_markup: replyMarkup,
    parse_mode: 'HTML',
  });
}

export async function finishTimezone(ctx: BotContext, user: UserRecord): Promise<void> {
  const source = ctx.session.timezoneSource ?? (ctx.session.subOnboarding ? 'registration' : 'settings');
  const fromSubOnboarding = ctx.session.subOnboarding;
  if (source === 'settings') {
    resetStep(ctx);
    await ctx.reply(copy.timezoneSaved(user.timeZone), { reply_markup: settingsKeyboard() });
    return;
  }

  ctx.session.timezoneSource = undefined;
  ctx.session.pendingEnlistment = undefined;
  await ctx.reply(copy.timezoneSaved(user.timeZone));
  if ((fromSubOnboarding || source === 'registration') && needsNames(user)) {
    await replyTerm(ctx, user, mainKeyboard());
    await promptNames(ctx);
    return;
  }
  resetStep(ctx);
  await replyTerm(ctx, user, mainKeyboard());
}

export async function continueSubOnboarding(ctx: BotContext): Promise<void> {
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  if (!hasServiceDates(user)) {
    ctx.session.subOnboarding = true;
    await promptServiceDates(ctx);
    return;
  }
  if (needsNames(user)) {
    ctx.session.subOnboarding = true;
    await promptNames(ctx);
  }
}

export async function sendGreeting(ctx: BotContext): Promise<void> {
  await ctx.reply(copy.greeting(displayName(ctx)), {
    parse_mode: 'HTML',
    reply_markup: subscribeKeyboard(),
  });
}

export async function replySettings(ctx: BotContext): Promise<void> {
  resetStep(ctx);
  await ctx.reply(copy.settingsMessage(await currentUser(ctx)), {
    parse_mode: 'HTML',
    reply_markup: settingsKeyboard(),
  });
}

export async function saveDates(user: UserRecord, enlistment: Date, demobilization: Date): Promise<UserRecord> {
  const saved = await updateUser(user.telegramId, (current) => ({
    ...current,
    enlistmentDate: toIsoDay(enlistment),
    demobilizationDate: toIsoDay(demobilization),
  }));
  return saved ?? (await saveUser({
    ...user,
    enlistmentDate: toIsoDay(enlistment),
    demobilizationDate: toIsoDay(demobilization),
  }));
}

export async function handleNamesInput(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const pair = copy.splitSlashPair(text);
  if (!pair) {
    await ctx.reply(copy.badNames(await girlName(ctx)), { reply_markup: settingsBackKeyboard() });
    return;
  }
  if (!pair.left || !pair.right) {
    await ctx.reply(copy.namesIncomplete(await girlName(ctx)), { reply_markup: settingsBackKeyboard() });
    return;
  }
  if (pair.left.length > copy.NAME_MAX_LENGTH || pair.right.length > copy.NAME_MAX_LENGTH) {
    await ctx.reply(copy.namesTooLong(await girlName(ctx)), { reply_markup: settingsBackKeyboard() });
    return;
  }

  await updateUser(user.telegramId, (current) => ({
    ...current,
    userName: pair.left,
    partnerName: pair.right,
  }));
  const fromSubOnboarding = ctx.session.subOnboarding;
  resetStep(ctx);
  await ctx.reply(copy.namesSaved(pair.left, pair.right), {
    parse_mode: 'HTML',
    reply_markup: fromSubOnboarding ? mainKeyboard() : settingsKeyboard(),
  });
}

export async function handleServiceDatesInput(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const pair = copy.splitSlashPair(text);
  if (!pair) {
    await ctx.reply(copy.badServiceDates(await girlName(ctx)), { reply_markup: settingsBackKeyboard() });
    return;
  }

  const enlistment = parseFullDate(pair.left);
  const demobilization = parseFullDate(pair.right);
  if (!enlistment || !demobilization) {
    await ctx.reply(copy.badServiceDates(await girlName(ctx)), { reply_markup: settingsBackKeyboard() });
    return;
  }
  if (demobilization <= enlistment) {
    await ctx.reply(copy.demobilizationBeforeEnlistment(await girlName(ctx)), {
      reply_markup: settingsBackKeyboard(),
    });
    return;
  }
  if (!serviceSpanAllowed(enlistment, demobilization)) {
    await ctx.reply(copy.serviceTooLong(await girlName(ctx)), { reply_markup: settingsBackKeyboard() });
    return;
  }

  const next = await saveDates(user, enlistment, demobilization);
  if (ctx.session.subOnboarding) {
    await promptTimezone(ctx, 'registration');
    return;
  }
  resetStep(ctx);
  await replyTerm(ctx, next, settingsKeyboard());
  await replyEventsOutsideSpan(ctx, next);
}

function demobilizationFromText(text: string, enlistment: Date): Date | null {
  if (text === BTN.days365) {
    return addDays(enlistment, 365);
  }
  if (text === BTN.days547) {
    return addDays(enlistment, 547);
  }
  return parseFullDate(text);
}

export async function handleEnlistmentInput(ctx: BotContext, text: string): Promise<void> {
  const date = parseFullDate(text);
  if (!date) {
    await ctx.reply(copy.badDate(await girlName(ctx)));
    return;
  }
  ctx.session.pendingEnlistment = toIsoDay(date);
  ctx.session.step = 'demobilization';
  await ctx.reply(copy.askDemobilization(await girlName(ctx)), { reply_markup: demobilizationKeyboard() });
}

export async function handleDemobilizationInput(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const enlistmentIso = ctx.session.pendingEnlistment;
  if (!enlistmentIso) {
    ctx.session.step = 'enlistment';
    await ctx.reply(copy.askEnlistment(await girlName(ctx)), { reply_markup: mainKeyboard() });
    return;
  }

  const enlistment = fromIsoDay(enlistmentIso);
  if (!enlistment) {
    ctx.session.step = 'enlistment';
    ctx.session.pendingEnlistment = undefined;
    await ctx.reply(copy.askEnlistment(await girlName(ctx)), { reply_markup: mainKeyboard() });
    return;
  }
  const demobilization = demobilizationFromText(text, enlistment);
  if (!demobilization) {
    await ctx.reply(copy.badDate(await girlName(ctx)));
    return;
  }
  if (demobilization <= enlistment) {
    await ctx.reply(copy.demobilizationBeforeEnlistment(await girlName(ctx)));
    return;
  }
  if (!serviceSpanAllowed(enlistment, demobilization)) {
    await ctx.reply(copy.serviceTooLong(await girlName(ctx)));
    return;
  }

  const next = await saveDates(user, enlistment, demobilization);
  ctx.session.pendingEnlistment = undefined;
  await promptTimezone(ctx, 'registration');
  await replyEventsOutsideSpan(ctx, next);
}

export async function handleFeedbackText(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const kind = ctx.session.feedbackKind;
  if (!kind || !isFeedbackKind(kind)) {
    await ctx.reply(copy.askFeedbackKind(await girlName(ctx)), {
      parse_mode: 'HTML',
      reply_markup: feedbackKindKeyboard(),
    });
    return;
  }
  if (!text) {
    await ctx.reply(copy.askFeedbackText(await girlName(ctx)));
    return;
  }
  if (text.length > copy.FEEDBACK_TEXT_LIMIT) {
    await ctx.reply(copy.feedbackTooLong(await girlName(ctx)));
    return;
  }
  await deliverFeedback(ctx, {
    id: '',
    fromId: user.telegramId,
    fromName: user.firstName,
    fromUsername: user.username,
    kind,
    text,
    createdAt: new Date().toISOString(),
  });
  resetStep(ctx);
  await ctx.reply(copy.feedbackReply(kind, await girlName(ctx)), {
    reply_markup: mainKeyboard(),
  });
}

export async function replyTimezoneReminder(ctx: BotContext, user: UserRecord): Promise<void> {
  const source = ctx.session.timezoneSource ?? 'settings';
  const selected = source === 'settings' ? user.timeZone : undefined;
  await ctx.reply(copy.timezonePickButton(await girlName(ctx)), {
    reply_markup: timezoneKeyboard(selected),
  });
}

export async function onStart(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    await ctx.reply(copy.groupHello(), { parse_mode: 'HTML' });
    return;
  }

  const payload = typeof ctx.match === 'string' ? ctx.match : '';
  const catalogId = catalogIdFromStartPayload(payload);
  if (catalogId) {
    await touchUser(ctx);
    await forgetDeleteList(ctx);
    const subscribed = ctx.from ? await isSubscribed(ctx, ctx.from.id) : 'no';
    if (subscribed === 'error' || subscribed === 'later') {
      await ctx.reply(copy.subscriptionCheckLater(await girlName(ctx)));
      return;
    }
    if (subscribed === 'no') {
      ctx.session.pendingCatalogStartId = catalogId;
      await sendGreeting(ctx);
      return;
    }
    const user = await currentUser(ctx);
    if (!user) {
      return;
    }
    resetStep(ctx);
    await addKnownEventById(ctx, user, catalogId);
    return;
  }

  await touchUser(ctx);
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await sendGreeting(ctx);
  if (!ctx.from) {
    return;
  }
  const subscribed = await isSubscribed(ctx, ctx.from.id);
  if (subscribed === 'error' || subscribed === 'later') {
    await ctx.reply(copy.subscriptionCheckLater(await girlName(ctx)));
    return;
  }
  if (subscribed === 'no') {
    return;
  }
  await continueSubOnboarding(ctx);
}

export async function onCheckSubscription(ctx: BotContext): Promise<void> {
  await ctx.answerCallbackQuery();
  if (!ctx.from || !isPrivateChat(ctx.chat)) {
    return;
  }

  await touchUser(ctx);
  const subscribed = await isSubscribed(ctx, ctx.from.id);
  if (subscribed === 'error' || subscribed === 'later') {
    await ctx.reply(copy.subscriptionCheckLater(await girlName(ctx)));
    return;
  }
  if (subscribed === 'no') {
    await ctx.reply(copy.needSubscription(await girlName(ctx)), { reply_markup: subscribeKeyboard() });
    return;
  }

  await ctx.reply(copy.subscriptionOk(await girlName(ctx)), { reply_markup: mainKeyboard() });
  const pendingCatalogId = ctx.session.pendingCatalogStartId;
  if (pendingCatalogId) {
    const user = await currentUser(ctx);
    ctx.session.pendingCatalogStartId = undefined;
    if (user) {
      await addKnownEventById(ctx, user, pendingCatalogId);
      return;
    }
  }
  await continueSubOnboarding(ctx);
}

export async function onAuthor(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await ctx.reply(copy.askFeedbackKind(await girlName(ctx)), {
    parse_mode: 'HTML',
    reply_markup: feedbackKindKeyboard(),
  });
}

export async function onCancel(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await ctx.reply(copy.cancelled(), { reply_markup: mainKeyboard() });
}

export async function onFeedbackKind(ctx: BotContext, kind: string): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
  if (!isFeedbackKind(kind)) {
    return;
  }
  ctx.session.step = 'feedback_text';
  ctx.session.feedbackKind = kind;
  await ctx.reply(copy.askFeedbackText(await girlName(ctx)), { reply_markup: mainKeyboard() });
}

export async function onSettingsNames(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await promptNames(ctx);
}

export async function onSettingsDates(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await promptServiceDates(ctx);
}

export async function onSettingsTimezone(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await promptTimezone(ctx, 'settings');
}

export async function onTimezonePick(ctx: BotContext, timeZone: string): Promise<void> {
  if (!isKnownTimeZone(timeZone)) {
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
  if (!isPrivateChat(ctx.chat) || !ctx.from) {
    return;
  }
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  try {
    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } });
  } catch (error) {
    console.error('Не удалось убрать клавиатуру часового пояса', error);
  }
  const next = (await updateUser(user.telegramId, (current) => ({ ...current, timeZone }))) ?? user;
  await finishTimezone(ctx, next);
}

export async function onDeleteDataAsk(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await ctx.reply(copy.deleteAllDataConfirm(await girlName(ctx)), {
    reply_markup: settingsDeleteConfirmKeyboard(),
  });
}

export async function onDeleteDataConfirm(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat) || !ctx.from) {
    await ctx.answerCallbackQuery();
    return;
  }
  await ctx.answerCallbackQuery();
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await clearUserData(ctx.from.id);
  await ctx.reply(copy.deleteAllDataDone(), { reply_markup: mainKeyboard() });
}

export async function onSettingsBack(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await replySettings(ctx);
}
