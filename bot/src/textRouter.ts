import type { Filter } from 'grammy';

import { girlName, touchUser } from './actors';
import type { BotContext } from './context';
import { resetStep } from './context';
import {
  leaveGroupDigest,
  registerGroupMember,
  replyGroupCalendar,
  replyGroupNearest,
  replyGroupMonths,
  replyGroupTerm,
  replyGroupWeeks,
  showGroupActiveRoster,
  showGroupAllRoster,
  showGroupCalendarAll,
  showGroupHolidays,
  showGroupNearestAll,
  showGroupSummary,
  handleTimerSettingsText,
  isTimerSettingsShowPhrase,
  showListsSettings,
  showMonths,
  showTerm,
  showWeeks,
} from './groupActions';
import { feedbackKindKeyboard, mainKeyboard } from './keyboards';
import {
  CALENDAR_WORD,
  NEAREST_EVENT_WORD,
  NEAREST_EVENTS_WORD,
  MONTHS_WORD,
  TIMER_WORD,
  WEEKS_WORD,
  askFromReply,
  defaultMonthAnchor,
  isActiveRosterPhrase,
  isAllRosterPhrase,
  isExactWord,
  isGroupEventsWord,
  isLeaveDigestPhrase,
  isNewTimerWord,
  isSummaryWord,
  parseCalendarChatAsk,
  parseCalendarPersonAsk,
  parseMonthsAsk,
  parseNearestEventAsk,
  parseTimerAsk,
  parseWeeksAsk,
  type TimerAsk,
} from './mention';
import { forgetDeleteList } from './messaging';
import {
  addKnownEvent,
  handleDeleteChoice,
  handleDeleteConfirm,
  handleEditChoice,
  handleEditValue,
  replyEvents,
  saveCustomEvent,
  saveKnownDate,
  showPrivateNearest,
} from './privateEvents';
import {
  handleDemobilizationInput,
  handleEnlistmentInput,
  handleFeedbackText,
  handleNamesInput,
  handleServiceDatesInput,
  replySettings,
  replyTerm,
  replyTimezoneReminder,
} from './privateProfile';
import * as copy from './texts';
import { BTN } from './texts';
import { getChat } from './store';
import { MOSCOW_TIME_ZONE, moscowCalendarToday, zonedToday } from './time';

const MENU_BUTTONS = new Set<string>([BTN.term, BTN.holidays, BTN.author, BTN.dates]);

type TextContext = Filter<BotContext, 'message:text'>;

async function routePersonAsk(
  ctx: TextContext,
  ask: TimerAsk,
  onPrivateSelf: () => Promise<void>,
  onGroup: (ask: TimerAsk) => Promise<void>,
): Promise<void> {
  if (ctx.chat.type === 'private') {
    if (ask.kind === 'self') {
      await onPrivateSelf();
      return;
    }
    await ctx.reply(copy.groupTimerOnlyInChat());
    return;
  }
  await onGroup(ask);
}

function calendarAsk(
  text: string,
  raw: string,
  entities: TextContext['message']['entities'],
  replyUserId: number | undefined,
  today: Date,
): { ask: TimerAsk; monthAnchor: Date; explicitMonth: boolean } | null {
  const fromReply = replyUserId ? askFromReply(text, [CALENDAR_WORD], replyUserId) : null;
  if (fromReply) {
    return { ask: fromReply, monthAnchor: defaultMonthAnchor(today), explicitMonth: false };
  }
  return parseCalendarPersonAsk(raw, entities, today);
}

async function handlePrivateText(ctx: TextContext, text: string): Promise<void> {
  const user = await touchUser(ctx);
  if (!user) {
    return;
  }

  if (text.trim().toLocaleLowerCase('ru').replace(/[.!]+$/u, '') === 'отмена') {
    await forgetDeleteList(ctx);
    resetStep(ctx);
    await ctx.reply(copy.cancelled(), { reply_markup: mainKeyboard() });
    return;
  }

  if (MENU_BUTTONS.has(text) && ctx.session.step !== 'none') {
    await forgetDeleteList(ctx);
    resetStep(ctx);
  }

  if (ctx.session.step === 'enlistment') {
    await handleEnlistmentInput(ctx, text);
    return;
  }
  if (ctx.session.step === 'demobilization') {
    await handleDemobilizationInput(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'feedback_text') {
    await handleFeedbackText(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_pick') {
    await addKnownEvent(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_custom') {
    await saveCustomEvent(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_date') {
    await saveKnownDate(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_delete') {
    await handleDeleteChoice(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_delete_confirm') {
    await handleDeleteConfirm(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_edit') {
    await handleEditChoice(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'event_edit_value') {
    await handleEditValue(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'names') {
    await handleNamesInput(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'service_dates') {
    await handleServiceDatesInput(ctx, user, text);
    return;
  }
  if (ctx.session.step === 'timezone') {
    await replyTimezoneReminder(ctx, user);
    return;
  }

  if (text === BTN.term) {
    await replyTerm(ctx, user);
    return;
  }
  if (text === BTN.holidays) {
    await replyEvents(ctx, user);
    return;
  }
  if (text === BTN.author) {
    await ctx.reply(copy.askFeedbackKind(await girlName(ctx)), {
      parse_mode: 'HTML',
      reply_markup: feedbackKindKeyboard(),
    });
    return;
  }
  if (text === BTN.dates) {
    await replySettings(ctx);
  }
}

export async function handleText(ctx: TextContext): Promise<void> {
  const text = ctx.message.text.trim();
  if (ctx.chat.type === 'private' && ctx.session.step !== 'none') {
    await handlePrivateText(ctx, text);
    return;
  }
  const replyFrom = ctx.message.reply_to_message?.from;
  const replyUserId = replyFrom && !replyFrom.is_bot ? replyFrom.id : undefined;

  const timerAsk =
    (replyUserId ? askFromReply(text, [TIMER_WORD], replyUserId) : null) ??
    parseTimerAsk(ctx.message.text, ctx.message.entities);
  if (timerAsk) {
    await routePersonAsk(ctx, timerAsk, () => showTerm(ctx), (ask) => replyGroupTerm(ctx, ask));
    return;
  }

  const weeksAsk =
    (replyUserId ? askFromReply(text, [WEEKS_WORD], replyUserId) : null) ??
    parseWeeksAsk(ctx.message.text, ctx.message.entities);
  if (weeksAsk) {
    await routePersonAsk(ctx, weeksAsk, () => showWeeks(ctx), (ask) => replyGroupWeeks(ctx, ask));
    return;
  }

  const monthsAsk =
    (replyUserId ? askFromReply(text, [MONTHS_WORD], replyUserId) : null) ??
    parseMonthsAsk(ctx.message.text, ctx.message.entities);
  if (monthsAsk) {
    await routePersonAsk(ctx, monthsAsk, () => showMonths(ctx), (ask) => replyGroupMonths(ctx, ask));
    return;
  }

  const nearestAsk =
    (replyUserId ? askFromReply(text, [NEAREST_EVENT_WORD], replyUserId) : null) ??
    parseNearestEventAsk(ctx.message.text, ctx.message.entities);
  if (nearestAsk) {
    await routePersonAsk(
      ctx,
      nearestAsk,
      () => showPrivateNearest(ctx),
      (ask) => replyGroupNearest(ctx, ask),
    );
    return;
  }

  if (isExactWord(text, NEAREST_EVENTS_WORD)) {
    await showGroupNearestAll(ctx);
    return;
  }

  const calendarToday =
    ctx.chat.type !== 'private'
      ? zonedToday((await getChat(ctx.chat.id))?.timeZone ?? MOSCOW_TIME_ZONE)
      : moscowCalendarToday();
  if (ctx.chat.type !== 'private') {
    const chatCalendar = parseCalendarChatAsk(text, calendarToday);
    if (chatCalendar) {
      await showGroupCalendarAll(ctx, chatCalendar.monthAnchor);
      return;
    }
  }

  const calendarParsed = calendarAsk(
    text,
    ctx.message.text,
    ctx.message.entities,
    replyUserId,
    calendarToday,
  );
  if (calendarParsed) {
    if (ctx.chat.type === 'private') {
      await ctx.reply(copy.groupFeatureOnly());
      return;
    }
    await replyGroupCalendar(ctx, calendarParsed.ask, calendarParsed.monthAnchor, calendarParsed.explicitMonth);
    return;
  }

  if (isLeaveDigestPhrase(text)) {
    await leaveGroupDigest(ctx);
    return;
  }

  if (isTimerSettingsShowPhrase(text)) {
    await showListsSettings(ctx);
    return;
  }
  if (await handleTimerSettingsText(ctx, ctx.message.text)) {
    return;
  }

  if (isNewTimerWord(text)) {
    await registerGroupMember(ctx);
    return;
  }
  if (isSummaryWord(text)) {
    await showGroupSummary(ctx);
    return;
  }
  if (isGroupEventsWord(text)) {
    await showGroupHolidays(ctx);
    return;
  }
  if (isActiveRosterPhrase(text)) {
    await showGroupActiveRoster(ctx);
    return;
  }
  if (isAllRosterPhrase(text)) {
    await showGroupAllRoster(ctx);
    return;
  }

  if (ctx.chat.type !== 'private') {
    return;
  }
  await handlePrivateText(ctx, text);
}
