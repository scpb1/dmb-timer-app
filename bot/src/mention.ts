import { startOfMonth } from 'date-fns';

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function personHtml(user: { firstName: string }): string {
  return escapeHtml(user.firstName.trim() || 'друг');
}

/** Ник со ссылкой на профиль. Текст ссылки – имя в Telegram. */
export function userLinkHtml(user: { telegramId: number; firstName: string }): string {
  return `<a href="tg://user?id=${user.telegramId}">${personHtml(user)}</a>`;
}

export function coupleHtml(user: { userName: string; partnerName: string; firstName: string }): string {
  const girl = user.userName.trim() || user.firstName.trim() || 'подруга';
  const partner = user.partnerName.trim();
  const girlEsc = escapeHtml(girl);
  if (partner) {
    return `${girlEsc} и ${escapeHtml(partner)}`;
  }
  return girlEsc;
}

/** Имена пары со ссылкой на профиль девушки. */
export function coupleLinkHtml(user: {
  telegramId: number;
  userName: string;
  partnerName: string;
  firstName: string;
}): string {
  return `<a href="tg://user?id=${user.telegramId}">${coupleHtml(user)}</a>`;
}

export function usernameTagHtml(user: { username: string | null }, include: boolean): string {
  if (!include) {
    return '';
  }
  const username = user.username?.replace(/^@/, '').trim();
  if (!username) {
    return '';
  }
  return ` (@${escapeHtml(username)})`;
}

export interface TimerMentionEntity {
  type: string;
  offset: number;
  length: number;
  user?: { id: number };
}

export type TimerAsk =
  | { kind: 'self' }
  | { kind: 'username'; username: string }
  | { kind: 'id'; telegramId: number };

export const TIMER_WORD = 'ддд';
export const WEEKS_WORD = 'ндд';
export const MONTHS_WORD = 'мдд';
export const NEAREST_EVENT_WORD = 'ближайшее событие';
export const NEAREST_EVENTS_WORD = 'ближайшие события';
export const CALENDAR_WORD = 'календарь';
export const CALENDAR_CHAT_WORD = 'календарь чата';

const MONTH_BY_NAME: Record<string, number> = {
  январь: 1,
  января: 1,
  февраль: 2,
  февраля: 2,
  март: 3,
  марта: 3,
  апрель: 4,
  апреля: 4,
  май: 5,
  мая: 5,
  июнь: 6,
  июня: 6,
  июль: 7,
  июля: 7,
  август: 8,
  августа: 8,
  сентябрь: 9,
  сентября: 9,
  октябрь: 10,
  октября: 10,
  ноябрь: 11,
  ноября: 11,
  декабрь: 12,
  декабря: 12,
};

export function parseRussianMonthName(token: string, today: Date): Date | null {
  const month = MONTH_BY_NAME[token.trim().toLocaleLowerCase('ru')];
  if (!month) {
    return null;
  }
  const thisYear = startOfMonth(new Date(today.getFullYear(), month - 1, 1));
  if (thisYear.getMonth() < today.getMonth()) {
    return startOfMonth(new Date(today.getFullYear() + 1, month - 1, 1));
  }
  return thisYear;
}

export function defaultMonthAnchor(today: Date): Date {
  return startOfMonth(today);
}
export const LEAVE_DIGEST_WORDS = ['убрать меня', 'выйти из сводки'] as const;
export function isExactWord(text: string, word: string): boolean {
  return text.trim().toLocaleLowerCase('ru') === word.toLocaleLowerCase('ru');
}

export function isLeaveDigestPhrase(text: string): boolean {
  const key = text.trim().toLocaleLowerCase('ru');
  return LEAVE_DIGEST_WORDS.some((phrase) => key === phrase);
}

export function parseMentionAsk(
  triggerWord: string,
  text: string,
  entities?: readonly TimerMentionEntity[],
): TimerAsk | null {
  const wordLower = triggerWord.toLocaleLowerCase('ru');
  if (text.trim().toLocaleLowerCase('ru') === wordLower) {
    return { kind: 'self' };
  }

  const leading = text.match(/^\s*/u)?.[0].length ?? 0;
  const word = text.slice(leading, leading + triggerWord.length);
  if (word.toLocaleLowerCase('ru') !== wordLower) {
    return null;
  }

  const afterWord = leading + word.length;
  const gap = text.slice(afterWord);
  if (!/^\s+\S/u.test(gap)) {
    return null;
  }

  const mention = (entities ?? []).find(
    (entity) =>
      (entity.type === 'mention' || entity.type === 'text_mention') && entity.offset >= afterWord,
  );
  if (mention) {
    if (text.slice(afterWord, mention.offset).trim() !== '') {
      return null;
    }
    if (text.slice(mention.offset + mention.length).trim() !== '') {
      return null;
    }
    if (mention.type === 'text_mention') {
      if (!mention.user) {
        return null;
      }
      return { kind: 'id', telegramId: mention.user.id };
    }
    const token = text.slice(mention.offset, mention.offset + mention.length).replace(/^@/, '').trim();
    if (!token) {
      return null;
    }
    return { kind: 'username', username: token };
  }

  const at = gap.trim().match(/^@([A-Za-z0-9_]{5,32})$/u);
  if (!at?.[1]) {
    return null;
  }
  return { kind: 'username', username: at[1] };
}

export function parseTimerAsk(text: string, entities?: readonly TimerMentionEntity[]): TimerAsk | null {
  return parseMentionAsk(TIMER_WORD, text, entities);
}

export function parseWeeksAsk(text: string, entities?: readonly TimerMentionEntity[]): TimerAsk | null {
  return parseMentionAsk(WEEKS_WORD, text, entities);
}

export function parseMonthsAsk(text: string, entities?: readonly TimerMentionEntity[]): TimerAsk | null {
  return parseMentionAsk(MONTHS_WORD, text, entities);
}

export function parseNearestEventAsk(text: string, entities?: readonly TimerMentionEntity[]): TimerAsk | null {
  return parseMentionAsk(NEAREST_EVENT_WORD, text, entities);
}

export function parseCalendarPersonAsk(
  text: string,
  entities: readonly TimerMentionEntity[] | undefined,
  today: Date,
): { ask: TimerAsk; monthAnchor: Date; explicitMonth: boolean } | null {
  const mention = parseMentionAsk(CALENDAR_WORD, text, entities);
  if (mention) {
    return { ask: mention, monthAnchor: defaultMonthAnchor(today), explicitMonth: false };
  }

  const trimmed = text.trim();
  const lower = trimmed.toLocaleLowerCase('ru');
  const wordLower = CALENDAR_WORD.toLocaleLowerCase('ru');
  if (lower === wordLower) {
    return { ask: { kind: 'self' }, monthAnchor: defaultMonthAnchor(today), explicitMonth: false };
  }

  const prefix = new RegExp(`^${escapeRegex(CALENDAR_WORD)}\\s+(.+)$`, 'iu');
  const restMatch = trimmed.match(prefix);
  if (!restMatch?.[1]) {
    return null;
  }
  const tail = restMatch[1].trim();
  if (tail.startsWith('@')) {
    return null;
  }
  const monthAnchor = parseRussianMonthName(tail, today);
  if (!monthAnchor) {
    return null;
  }
  return { ask: { kind: 'self' }, monthAnchor, explicitMonth: true };
}

export function parseCalendarChatAsk(text: string, today: Date): { monthAnchor: Date } | null {
  const trimmed = text.trim();
  const lower = trimmed.toLocaleLowerCase('ru');
  const prefixLower = CALENDAR_CHAT_WORD.toLocaleLowerCase('ru');
  if (lower === prefixLower) {
    return { monthAnchor: defaultMonthAnchor(today) };
  }
  if (!lower.startsWith(`${prefixLower} `)) {
    return null;
  }
  const tail = trimmed.slice(CALENDAR_CHAT_WORD.length).trim();
  if (tail === '') {
    return { monthAnchor: defaultMonthAnchor(today) };
  }
  const monthAnchor = parseRussianMonthName(tail, today);
  if (!monthAnchor) {
    return null;
  }
  return { monthAnchor };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function askFromReply(text: string, triggerWords: string[], replyUserId: number): TimerAsk | null {
  for (const word of triggerWords) {
    if (isExactWord(text, word)) {
      return { kind: 'id', telegramId: replyUserId };
    }
  }
  return null;
}

export function isSummaryWord(text: string): boolean {
  return isExactWord(text, 'сводка');
}

const ACTIVE_ROSTER_PHRASE = 'список участников чата';
const ALL_ROSTER_PHRASE = 'список всех участников чата';

export function isActiveRosterPhrase(text: string): boolean {
  return isExactWord(text, ACTIVE_ROSTER_PHRASE);
}

export function isAllRosterPhrase(text: string): boolean {
  return isExactWord(text, ALL_ROSTER_PHRASE);
}

const GROUP_EVENTS_WORD = 'события';

export function isGroupEventsWord(text: string): boolean {
  return isExactWord(text, GROUP_EVENTS_WORD);
}

const NEW_TIMER_WORD = 'новый таймер';

export function isNewTimerWord(text: string): boolean {
  return isExactWord(text, NEW_TIMER_WORD);
}
