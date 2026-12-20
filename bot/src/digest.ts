import type { Api } from 'grammy';

import { retryAfterSec } from './apiQueue';
import { eventsOnDate, joinEventNames, normalizeEventName, useEventDayCache } from './events';
import { isDeliveryChatGone, supergroupMigrateId } from './grammyErrors';
import { TELEGRAM_MESSAGE_LIMIT } from './limits';
import { coupleHtml, escapeHtml, usernameTagHtml } from './mention';
import {
  calculateServiceProgress,
  fromIsoDay,
  serviceTimeBreakdowns,
  type ServiceProgress,
} from './progress';
import {
  autoScheduleEnabled,
  clockReached,
  scheduleFiresOnDay,
} from './chatSchedule';
import {
  getChat,
  getUsersByIds,
  listChatsDue,
  markChatDigest,
  markChatHoliday,
  markChatMilestone,
  markChatTomorrow,
  migrateChatId,
  rememberSentNotices,
  removeChatMembers,
  sentNoticeKeys,
  setChatPresent,
  type ChatRecord,
  type DigestDaysMode,
  type UserRecord,
} from './store';
import { hasServiceDates } from './serviceUser';
import { sleep } from './sleep';
import { moscowCalendarToday, moscowDayKey, moscowParts, TOMORROW_EVENING_HOUR, zonedNow } from './time';
import {
  buildTomorrowPreviewLines,
  digestHolidayJoinHint,
  digestListJoinHint,
  groupDemobilizationCelebration,
  groupEnlistmentCelebration,
} from './texts';

const DIGEST_HEADER = '🪖 <b>Ближайшие дембеля:</b>\n\n';
const DIGEST_ELLIPSIS = '...';

const htmlOptions = {
  parse_mode: 'HTML' as const,
  link_preview_options: { is_disabled: true },
};

interface DigestRow {
  sort: number;
  line: string;
}

async function applyChatMigration(oldId: number, error: unknown): Promise<number | null> {
  const nextId = supergroupMigrateId(error);
  if (nextId === null) {
    return null;
  }
  await migrateChatId(oldId, nextId);
  console.log(`Чат ${oldId} мигрировал в супергруппу ${nextId}, id в хранилище обновлён.`);
  return nextId;
}

async function noteChatLeft(chat: ChatRecord, error: unknown): Promise<void> {
  if (!isDeliveryChatGone(error)) {
    return;
  }
  chat.botPresent = false;
  await setChatPresent(chat.chatId, false);
}

function daysUntilDemob(progress: ServiceProgress): number | null {
  if (progress.phase === 'before') {
    return null;
  }
  if (progress.phase === 'after') {
    return progress.daysAfterEnd === 0 ? 0 : null;
  }
  return progress.daysLeft;
}

function summaryDaysAndProgress(
  enlistment: Date,
  demobilization: Date,
  mode: DigestDaysMode,
  calendarToday: Date,
  clockNow: Date,
  timeZone: string,
): { days: number | null; progress: ServiceProgress } {
  if (mode === 'calendar') {
    const progress = calculateServiceProgress(enlistment, demobilization, calendarToday);
    return { days: daysUntilDemob(progress), progress };
  }
  const clock = zonedNow(timeZone, clockNow);
  const progress = calculateServiceProgress(enlistment, demobilization, clock);
  if (progress.phase === 'before') {
    return { days: null, progress };
  }
  if (progress.phase === 'after') {
    return { days: progress.daysAfterEnd === 0 ? 0 : null, progress };
  }
  const remaining = serviceTimeBreakdowns(enlistment, demobilization, clock, progress.phase).remaining;
  return { days: remaining.days, progress };
}

function rowLine(user: UserRecord, days: number, progress: ServiceProgress): string {
  const label = coupleHtml(user);
  if (days === 0) {
    return `${label}: 🎖️ <b>ДЕМБЕЛЬ</b>`;
  }
  if (progress.phase === 'active' && progress.daysPassed === 0) {
    return `${label}: 💔 <b>ПРИЗЫВ</b>`;
  }
  return `${label}: ${days} ддд`;
}

export function buildDigestRows(
  users: UserRecord[],
  calendarToday: Date,
  daysMode: DigestDaysMode = 'calendar',
  now: Date = new Date(),
): DigestRow[] {
  const rows: DigestRow[] = [];
  for (const user of users) {
    if (!hasServiceDates(user)) {
      continue;
    }
    const enlistment = fromIsoDay(user.enlistmentDate);
    const demobilization = fromIsoDay(user.demobilizationDate);
    if (!enlistment || !demobilization) {
      continue;
    }
    const { days, progress } = summaryDaysAndProgress(
      enlistment,
      demobilization,
      daysMode,
      calendarToday,
      now,
      user.timeZone,
    );
    if (days === null) {
      continue;
    }
    rows.push({ sort: days, line: rowLine(user, days, progress) });
  }
  rows.sort((a, b) => a.sort - b.sort || a.line.localeCompare(b.line, 'ru'));
  return rows;
}

function digestListFooter(): string {
  return `\n\n${digestListJoinHint()}`;
}

export function packDigest(lines: string[]): string {
  if (lines.length === 0) {
    return DIGEST_HEADER.trimEnd();
  }

  const footer = digestListFooter();
  const whole = `${DIGEST_HEADER}${lines.join('\n')}${footer}`;
  if (whole.length <= TELEGRAM_MESSAGE_LIMIT) {
    return whole;
  }

  const tail = `\n${DIGEST_ELLIPSIS}`;
  let count = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const hiddenAfter = lines.length - (index + 1);
    const body = lines.slice(0, index + 1).join('\n');
    const text = `${DIGEST_HEADER}${body}${hiddenAfter > 0 ? tail : ''}${footer}`;
    if (text.length > TELEGRAM_MESSAGE_LIMIT) {
      break;
    }
    count = index + 1;
  }

  if (count === 0) {
    const room = TELEGRAM_MESSAGE_LIMIT - DIGEST_HEADER.length - tail.length - footer.length;
    return `${DIGEST_HEADER}${lines[0].slice(0, Math.max(1, room))}${tail}${footer}`;
  }

  const hiddenAfter = lines.length - count;
  return `${DIGEST_HEADER}${lines.slice(0, count).join('\n')}${hiddenAfter > 0 ? tail : ''}${footer}`;
}

export function buildDigestText(
  users: UserRecord[],
  calendarToday: Date,
  daysMode: DigestDaysMode = 'calendar',
  now: Date = new Date(),
): string | null {
  const lines = buildDigestRows(users, calendarToday, daysMode, now).map((row) => row.line);
  if (lines.length === 0) {
    return null;
  }
  return packDigest(lines);
}

const HOLIDAY_INTRO = 'Поздравляю с пройденным событием! 🤍';

const MILESTONE_ENLISTMENT = normalizeEventName('Призыв');
const MILESTONE_DEMOBILIZATION = normalizeEventName('Дембель');

function isMilestoneEvent(name: string): boolean {
  const key = normalizeEventName(name);
  return key === MILESTONE_ENLISTMENT || key === MILESTONE_DEMOBILIZATION;
}

function holidayPersonLine(
  user: UserRecord,
  title: string,
  tagUsername: boolean,
): string {
  const couple = coupleHtml(user);
  const eventTitle = escapeHtml(title.toLocaleLowerCase('ru'));
  const tag = usernameTagHtml(user, tagUsername);
  return `${couple} празднуют <b>${eventTitle}</b>${tag}.`;
}

export interface DeliveryPiece {
  text: string;
  keys: string[];
}

export function milestoneNoticeKey(telegramId: number, kind: 'enlistment' | 'demobilization'): string {
  return `${telegramId}:${kind}`;
}

export function buildMilestonePieces(users: UserRecord[], today: Date, alreadySent?: Set<string>): DeliveryPiece[] {
  const pieces: DeliveryPiece[] = [];
  for (const user of users) {
    const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
    const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
    const names = eventsOnDate(user.events, enlistment, demobilization, today);
    let hasDemob = false;
    let hasEnlistment = false;
    for (const name of names) {
      const key = normalizeEventName(name);
      if (key === MILESTONE_DEMOBILIZATION) {
        hasDemob = true;
      } else if (key === MILESTONE_ENLISTMENT) {
        hasEnlistment = true;
      }
    }
    if (hasEnlistment) {
      const key = milestoneNoticeKey(user.telegramId, 'enlistment');
      if (!alreadySent?.has(key)) {
        pieces.push({ text: groupEnlistmentCelebration(user), keys: [key] });
      }
    }
    if (hasDemob) {
      const key = milestoneNoticeKey(user.telegramId, 'demobilization');
      if (!alreadySent?.has(key)) {
        pieces.push({ text: groupDemobilizationCelebration(user), keys: [key] });
      }
    }
  }
  return packPieces(pieces);
}

export function buildMilestoneMessages(users: UserRecord[], today: Date): string[] {
  return buildMilestonePieces(users, today).map((piece) => piece.text);
}

export function holidayNoticeKey(telegramId: number, title: string): string {
  return `${telegramId}:${normalizeEventName(title)}`;
}

export function buildHolidayLinePieces(
  users: UserRecord[],
  today: Date,
  tagUsernames = false,
  alreadySent?: Set<string>,
): DeliveryPiece[] {
  const groups = new Map<string, { title: string; people: Map<number, UserRecord> }>();

  for (const user of users) {
    const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
    const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
    const names = eventsOnDate(user.events, enlistment, demobilization, today).filter(
      (name) => !isMilestoneEvent(name),
    );
    if (names.length === 0) {
      continue;
    }
    const noticeKeys = names.map((name) => holidayNoticeKey(user.telegramId, name));
    if (noticeKeys.every((key) => alreadySent?.has(key))) {
      continue;
    }
    const title = joinEventNames(names);
    const groupKey = normalizeEventName(title);
    let group = groups.get(groupKey);
    if (!group) {
      group = { title, people: new Map() };
      groups.set(groupKey, group);
    }
    group.people.set(user.telegramId, user);
  }

  if (groups.size === 0) {
    return [];
  }

  const pieces: DeliveryPiece[] = [{ text: HOLIDAY_INTRO, keys: [] }, { text: '', keys: [] }];
  const sorted = [...groups.values()].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  for (const group of sorted) {
    const people = [...group.people.values()].sort((a, b) => coupleHtml(a).localeCompare(coupleHtml(b), 'ru'));
    for (const user of people) {
      const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
      const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
      const names = eventsOnDate(user.events, enlistment, demobilization, today).filter(
        (name) => !isMilestoneEvent(name),
      );
      pieces.push({
        text: holidayPersonLine(user, joinEventNames(names), tagUsernames),
        keys: names.map((name) => holidayNoticeKey(user.telegramId, name)),
      });
    }
  }
  pieces.push({ text: '', keys: [] }, { text: digestHolidayJoinHint(), keys: [] });
  return pieces;
}

export function buildHolidayLines(
  users: UserRecord[],
  today: Date,
  tagUsernames = false,
): string[] {
  return packPieces(buildHolidayLinePieces(users, today, tagUsernames)).map((piece) => piece.text);
}

function closeDanglingHtml(text: string): string {
  const open: string[] = [];
  const re = /<\/?([a-z0-9]+)[^>]*>/gi;
  for (const match of text.matchAll(re)) {
    const full = match[0];
    const name = match[1].toLowerCase();
    if (full.startsWith('</')) {
      const index = open.lastIndexOf(name);
      if (index >= 0) {
        open.splice(index, 1);
      }
      continue;
    }
    if (!full.endsWith('/>')) {
      open.push(name);
    }
  }
  return text + open.reverse().map((name) => `</${name}>`).join('');
}

function cutBeforeBrokenMarkup(text: string): string {
  let slice = text;
  const lastLt = slice.lastIndexOf('<');
  const lastGt = slice.lastIndexOf('>');
  if (lastLt > lastGt) {
    slice = slice.slice(0, Math.max(0, lastLt));
  }
  const amp = slice.lastIndexOf('&');
  const semi = slice.lastIndexOf(';');
  if (amp > semi) {
    slice = slice.slice(0, Math.max(0, amp));
  }
  return slice;
}

export function fitHtmlLine(line: string, limit: number): string {
  if (line.length <= limit) {
    return line;
  }
  const note = ' …';
  let room = Math.max(1, limit - note.length);
  let closed = '';
  while (room > 0) {
    closed = closeDanglingHtml(cutBeforeBrokenMarkup(line.slice(0, room)).trimEnd());
    if (`${closed}${note}`.length <= limit) {
      break;
    }
    room -= 1;
  }
  return `${closed}${note}`;
}

export function packPieces(pieces: DeliveryPiece[]): DeliveryPiece[] {
  const messages: DeliveryPiece[] = [];
  let current: DeliveryPiece[] = [];
  let size = 0;

  const flush = (): void => {
    if (current.length === 0) {
      return;
    }
    messages.push({
      text: current.map((piece) => piece.text).join('\n'),
      keys: current.flatMap((piece) => piece.keys),
    });
    current = [];
    size = 0;
  };

  for (const piece of pieces) {
    const text = piece.text.length > TELEGRAM_MESSAGE_LIMIT ? fitHtmlLine(piece.text, TELEGRAM_MESSAGE_LIMIT) : piece.text;
    const next = size === 0 ? text.length : size + 1 + text.length;
    if (next > TELEGRAM_MESSAGE_LIMIT && current.length > 0) {
      flush();
    }
    current.push({ text, keys: piece.keys });
    size = size === 0 ? text.length : size + 1 + text.length;
  }
  flush();
  return messages;
}

export function packMessages(lines: string[]): string[] {
  return packPieces(lines.map((text) => ({ text, keys: [] }))).map((piece) => piece.text);
}

export function emptyDigestText(): string {
  return [DIGEST_HEADER.trimEnd(), '', 'Пусто', '', digestListJoinHint()].join('\n');
}

export function emptyHolidayText(): string {
  return ['Сегодня ни у кого нет события', '', digestHolidayJoinHint()].join('\n');
}

export interface DigestFit {
  limit: number;
  typicalLine: number;
  typicalUsers: number;
  worstUsernameLine: number;
  worstUsernameUsers: number;
  worstNameLine: number;
  worstNameUsers: number;
}

export function digestFitEstimate(): DigestFit {
  const budget = TELEGRAM_MESSAGE_LIMIT - DIGEST_HEADER.length - `\n${DIGEST_ELLIPSIS}`.length;

  const typical = 'Аня: 128 ддд\n';
  const worstUsername = `${'u'.repeat(32)}: 1000 ддд\n`;
  const worstName = `${'Я'.repeat(64)}: 1000 ддд\n`;

  return {
    limit: TELEGRAM_MESSAGE_LIMIT,
    typicalLine: typical.length,
    typicalUsers: Math.floor(budget / typical.length),
    worstUsernameLine: worstUsername.length,
    worstUsernameUsers: Math.floor(budget / worstUsername.length),
    worstNameLine: worstName.length,
    worstNameUsers: Math.floor(budget / worstName.length),
  };
}

class FloodWait extends Error {
  constructor() {
    super('flood-wait');
    this.name = 'FloodWait';
  }
}

let sendNotBefore = 0;

function rememberFlood(error: unknown): void {
  const sec = retryAfterSec(error);
  if (sec !== null && sec > 0) {
    sendNotBefore = Math.max(sendNotBefore, Date.now() + sec * 1000);
  }
}

function assertCanSend(): void {
  if (Date.now() < sendNotBefore) {
    throw new FloodWait();
  }
}

async function loadChatUsers(chat: ChatRecord): Promise<UserRecord[]> {
  const users = await getUsersByIds(chat.memberIds);
  const found = new Set(users.map((user) => user.telegramId));
  const gone = chat.memberIds.filter((id) => !found.has(id));
  if (gone.length > 0) {
    await removeChatMembers(chat.chatId, gone);
  }
  return users;
}

async function sendHtml(
  api: Api,
  chatId: number,
  text: string,
  replyToMessageId?: number,
): Promise<number> {
  const opts = {
    ...htmlOptions,
    ...(replyToMessageId
      ? {
          reply_parameters: {
            message_id: replyToMessageId,
            allow_sending_without_reply: true,
          },
        }
      : {}),
  };
  assertCanSend();
  try {
    await api.sendMessage(chatId, text, opts);
    return chatId;
  } catch (error) {
    rememberFlood(error);
    if (retryAfterSec(error) !== null) {
      throw new FloodWait();
    }
    const migrated = await applyChatMigration(chatId, error);
    if (migrated === null) {
      throw error;
    }
    try {
      await api.sendMessage(migrated, text, opts);
      return migrated;
    } catch (retryError) {
      rememberFlood(retryError);
      if (retryAfterSec(retryError) !== null) {
        throw new FloodWait();
      }
      throw retryError;
    }
  }
}

async function chatUsersForDelivery(
  chatId: number,
): Promise<{ users: UserRecord[]; chatId: number; digestDaysMode: DigestDaysMode } | null> {
  const chat = await getChat(chatId);
  if (!chat) {
    return null;
  }
  const users = await loadChatUsers(chat);
  return { users, chatId: chat.chatId, digestDaysMode: chat.digestDaysMode };
}

export async function deliverChatHolidays(
  api: Api,
  chatId: number,
  replyToMessageId?: number,
  alwaysReply = false,
): Promise<void> {
  const delivery = await chatUsersForDelivery(chatId);
  if (!delivery) {
    if (alwaysReply) {
      await sendHtml(api, chatId, emptyHolidayText(), replyToMessageId);
    }
    return;
  }

  let effectiveId = delivery.chatId;
  const { users } = delivery;
  const today = moscowCalendarToday();
  const tagUsernames = replyToMessageId === undefined;
  const milestones = buildMilestonePieces(users, today);
  for (const message of milestones) {
    effectiveId = await sendHtml(api, effectiveId, message.text, replyToMessageId);
  }
  const holidayMessages = packPieces(buildHolidayLinePieces(users, today, tagUsernames));
  for (const message of holidayMessages) {
    effectiveId = await sendHtml(api, effectiveId, message.text, replyToMessageId);
  }
  if (alwaysReply && milestones.length === 0 && holidayMessages.length === 0) {
    await sendHtml(api, effectiveId, emptyHolidayText(), replyToMessageId);
  }
}

export async function presentChatUsers(
  chatId: number,
): Promise<{ users: UserRecord[]; chatId: number } | null> {
  return chatUsersForDelivery(chatId);
}

export async function deliverChatDigest(
  api: Api,
  chatId: number,
  replyToMessageId?: number,
): Promise<void> {
  const delivery = await chatUsersForDelivery(chatId);
  if (!delivery) {
    return;
  }

  const { users, digestDaysMode } = delivery;
  const today = moscowCalendarToday();
  const digest = buildDigestText(users, today, digestDaysMode) ?? emptyDigestText();
  await sendHtml(api, delivery.chatId, digest, replyToMessageId);
}

let ticking = false;
const CHAT_SEND_GAP_MS = 1_500;
const QUIET_AFTER_ERROR_MS = 15 * 60 * 1000;
const chatQuietUntil = new Map<number, number>();

async function sendPieces(
  api: Api,
  chat: ChatRecord,
  chatId: number,
  pieces: DeliveryPiece[],
  notice: { day: string; kind: string } | null,
  onGone: () => Promise<void>,
  failureLog: string,
): Promise<{ chatId: number; flood: boolean; stopped: boolean }> {
  let deliveredChatId = chatId;
  try {
    for (let index = 0; index < pieces.length; index += 1) {
      if (index > 0) {
        await sleep(CHAT_SEND_GAP_MS);
      }
      const piece = pieces[index];
      deliveredChatId = await sendHtml(api, deliveredChatId, piece.text);
      if (notice && piece.keys.length > 0) {
        await rememberSentNotices(deliveredChatId, notice.day, notice.kind, piece.keys);
      }
    }
    return { chatId: deliveredChatId, flood: false, stopped: false };
  } catch (error) {
    if (error instanceof FloodWait) {
      return { chatId: deliveredChatId, flood: true, stopped: true };
    }
    console.error(failureLog, error);
    await noteChatLeft(chat, error);
    if (isDeliveryChatGone(error)) {
      await onGone();
    } else {
      chatQuietUntil.set(chat.chatId, Date.now() + QUIET_AFTER_ERROR_MS);
    }
    return { chatId: deliveredChatId, flood: false, stopped: true };
  }
}

async function runTick(api: Api): Promise<void> {
  if (Date.now() < sendNotBefore) {
    return;
  }
  const now = new Date();
  const todayKey = moscowDayKey(now);
  const today = moscowCalendarToday(now);
  const parts = moscowParts(now);
  const hourNow = parts.hour;
  const minuteNow = parts.minute;
  useEventDayCache(true);
  try {
    await runDueChats(api, todayKey, today, hourNow, minuteNow);
  } finally {
    useEventDayCache(false);
  }
}

async function runDueChats(
  api: Api,
  todayKey: string,
  today: Date,
  hourNow: number,
  minuteNow: number,
): Promise<void> {
  for (const chat of await listChatsDue(todayKey, hourNow, TOMORROW_EVENING_HOUR)) {
    if ((chatQuietUntil.get(chat.chatId) ?? 0) > Date.now()) {
      continue;
    }

    let users: UserRecord[];
    try {
      users = await loadChatUsers(chat);
    } catch (error) {
      console.error(`Не собрала участников чата ${chat.chatId}`, error);
      continue;
    }

    let chatId = chat.chatId;
    const digestHour = chat.digestHour;
    const digestMinute = chat.digestMinute;
    const eventsHour = chat.eventsHour ?? digestHour;
    const eventsMinute = chat.eventsMinute;
    const eventsAuto = autoScheduleEnabled(chat.eventsSchedule);
    const digestAuto = autoScheduleEnabled(chat.digestSchedule);
    const eventsClockReady = clockReached(eventsHour, eventsMinute, hourNow, minuteNow);
    const digestClockReady = clockReached(digestHour, digestMinute, hourNow, minuteNow);
    const eventsDayReady = scheduleFiresOnDay(chat.eventsSchedule, today, null, todayKey);

    if (
      eventsAuto &&
      eventsClockReady &&
      eventsDayReady &&
      hourNow >= eventsHour &&
      chat.lastMilestoneOn !== todayKey
    ) {
      const already = await sentNoticeKeys(chatId, todayKey, 'milestone');
      const pieces = buildMilestonePieces(users, today, already);
      if (pieces.length === 0) {
        if (users.length > 0) {
          await markChatMilestone(chatId, todayKey);
        }
      } else {
        const sent = await sendPieces(
          api,
          chat,
          chatId,
          pieces,
          { day: todayKey, kind: 'milestone' },
          async () => {
            await markChatMilestone(chat.chatId, todayKey);
          },
          `Вехи в чате ${chat.chatId} не отправились`,
        );
        if (sent.flood) {
          return;
        }
        if (sent.stopped || !chat.botPresent) {
          continue;
        }
        await markChatMilestone(sent.chatId, todayKey);
        chatId = sent.chatId;
      }
    }

    if (!chat.botPresent) {
      continue;
    }

    if (eventsAuto && hourNow >= TOMORROW_EVENING_HOUR && chat.lastTomorrowOn !== todayKey) {
      const pieces = buildTomorrowPreviewLines(users, today).map((text) => ({ text, keys: [] as string[] }));
      if (pieces.length === 0) {
        await markChatTomorrow(chatId, todayKey);
      } else {
        const sent = await sendPieces(
          api,
          chat,
          chatId,
          pieces,
          null,
          async () => {
            await markChatTomorrow(chat.chatId, todayKey);
          },
          `Напоминание «завтра» в чате ${chat.chatId} не отправилось`,
        );
        if (sent.flood) {
          return;
        }
        if (sent.stopped || !chat.botPresent) {
          continue;
        }
        await markChatTomorrow(sent.chatId, todayKey);
        chatId = sent.chatId;
      }
    }

    if (!chat.botPresent) {
      continue;
    }

    if (
      eventsAuto &&
      eventsClockReady &&
      eventsDayReady &&
      hourNow >= eventsHour &&
      chat.lastHolidayOn !== todayKey
    ) {
      const already = await sentNoticeKeys(chatId, todayKey, 'holiday');
      const pieces = packPieces(buildHolidayLinePieces(users, today, true, already));
      if (pieces.length === 0) {
        if (users.length > 0) {
          await markChatHoliday(chatId, todayKey);
        }
      } else {
        const sent = await sendPieces(
          api,
          chat,
          chatId,
          pieces,
          { day: todayKey, kind: 'holiday' },
          async () => {
            await markChatHoliday(chat.chatId, todayKey);
          },
          `Праздники в чате ${chat.chatId} не отправились`,
        );
        if (sent.flood) {
          return;
        }
        if (sent.stopped || !chat.botPresent) {
          continue;
        }
        await markChatHoliday(sent.chatId, todayKey);
        chatId = sent.chatId;
      }
    }

    if (!chat.botPresent) {
      continue;
    }

    const fresh = (await getChat(chatId)) ?? chat;
    if (!digestAuto || !digestClockReady || hourNow < digestHour) {
      continue;
    }
    if (!scheduleFiresOnDay(fresh.digestSchedule, today, fresh.lastDigestOn, todayKey)) {
      continue;
    }

    try {
      const digest = buildDigestText(users, today, fresh.digestDaysMode);
      if (!digest) {
        if (users.length > 0) {
          await markChatDigest(chatId, todayKey);
        }
        continue;
      }
      chatId = await sendHtml(api, chatId, digest);
      await markChatDigest(chatId, todayKey);
    } catch (error) {
      if (error instanceof FloodWait) {
        return;
      }
      console.error(`Сводка в чате ${fresh.chatId} не отправилась`, error);
      await noteChatLeft(fresh, error);
      if (isDeliveryChatGone(error)) {
        await markChatDigest(fresh.chatId, todayKey);
      }
    }
  }
}

let startTimeout: ReturnType<typeof setTimeout> | null = null;
let intervalId: ReturnType<typeof setInterval> | null = null;

export function startGroupScheduler(api: Api): void {
  const tick = (): void => {
    if (ticking) {
      return;
    }
    ticking = true;
    void runTick(api)
      .catch((error: unknown) => {
        console.error('Сводка бесед:', error);
      })
      .finally(() => {
        ticking = false;
      });
  };

  startTimeout = setTimeout(tick, 5_000);
  intervalId = setInterval(tick, 30_000);
}

export async function stopGroupScheduler(): Promise<void> {
  if (startTimeout) {
    clearTimeout(startTimeout);
    startTimeout = null;
  }
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  const deadline = Date.now() + 20_000;
  while (ticking && Date.now() < deadline) {
    await sleep(100);
  }
}
