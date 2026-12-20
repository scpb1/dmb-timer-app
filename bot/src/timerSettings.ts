import { autoScheduleEnabled, formatClock } from './chatSchedule';
import { canManageChatRules, chatTitle, isGroupChat, isPrivateChat } from './actors';
import type { BotContext } from './context';
import {
  ensureChat,
  setChatDigestClock,
  setChatDigestDaysMode,
  setChatDigestSchedule,
  setChatEventsClock,
  setChatEventsSchedule,
  setChatTimeZone,
  type ChatRecord,
} from './store';
import * as copy from './texts';
import {
  parseTimerSettingsCommand,
  scheduleSavedPhrase,
  type TimerSettingsCommand,
} from './timerSettingsParse';
export { isTimerSettingsShowPhrase } from './timerSettingsParse';

async function requireSettingsAdmin(ctx: BotContext): Promise<{ chatId: number; title: string } | null> {
  if (isPrivateChat(ctx.chat)) {
    await ctx.reply(copy.groupFeatureOnly());
    return null;
  }
  if (!isGroupChat(ctx.chat)) {
    return null;
  }
  if (!(await canManageChatRules(ctx))) {
    await ctx.reply(copy.digestAdminsOnly(), { parse_mode: 'HTML' });
    return null;
  }
  return { chatId: ctx.chat.id, title: chatTitle(ctx) };
}

export async function showTimerSettingsPanel(ctx: BotContext): Promise<void> {
  const gate = await requireSettingsAdmin(ctx);
  if (!gate) {
    return;
  }
  const chat = await ensureChat(gate.chatId, gate.title);
  await ctx.reply(copy.timerSettingsMessage(chat), { parse_mode: 'HTML' });
}

async function replySaved(ctx: BotContext, line: string): Promise<void> {
  await ctx.reply(line, { parse_mode: 'HTML' });
}

function clockSavedLabel(label: string, hour: number, minute: number): string {
  return `${label}: не раньше ${formatClock(hour, minute)} МСК`;
}

async function applyCommand(
  ctx: BotContext,
  gate: { chatId: number; title: string },
  command: TimerSettingsCommand,
): Promise<void> {
  let chat: ChatRecord;
  switch (command.action) {
    case 'show':
      await showTimerSettingsPanel(ctx);
      return;
    case 'digest_schedule':
      chat = await setChatDigestSchedule(gate.chatId, gate.title, command.schedule);
      await replySaved(ctx, copy.settingsChangeSaved(scheduleSavedPhrase('Автосводка', chat.digestSchedule)));
      return;
    case 'events_schedule':
      chat = await setChatEventsSchedule(gate.chatId, gate.title, command.schedule);
      await replySaved(ctx, copy.settingsChangeSaved(scheduleSavedPhrase('Автопоздравления', chat.eventsSchedule)));
      return;
    case 'digest_time':
      chat = await setChatDigestClock(gate.chatId, gate.title, command.hour, command.minute);
      await replySaved(
        ctx,
        copy.settingsChangeSaved(clockSavedLabel('Время сводки', chat.digestHour, chat.digestMinute)),
      );
      return;
    case 'events_time':
      chat = await setChatEventsClock(gate.chatId, gate.title, command.hour, command.minute);
      await replySaved(
        ctx,
        copy.settingsChangeSaved(clockSavedLabel('Время поздравлений', chat.eventsHour, chat.eventsMinute)),
      );
      return;
    case 'ddd_mode':
      chat = await setChatDigestDaysMode(gate.chatId, gate.title, command.mode);
      await replySaved(ctx, copy.settingsChangeSaved(copy.digestDaysModeSaved(chat.digestDaysMode)));
      return;
    case 'time_zone':
      chat = await setChatTimeZone(gate.chatId, gate.title, command.timeZone);
      await replySaved(ctx, copy.settingsChangeSaved(copy.chatTimeZoneSaved(chat.timeZone)));
      return;
    default:
      return;
  }
}

export async function handleTimerSettingsText(ctx: BotContext, text: string): Promise<boolean> {
  const command = parseTimerSettingsCommand(text);
  if (!command) {
    return false;
  }
  const gate = await requireSettingsAdmin(ctx);
  if (!gate) {
    return true;
  }
  await applyCommand(ctx, gate, command);
  return true;
}

export async function showListsSettings(ctx: BotContext, _raw = ''): Promise<void> {
  await showTimerSettingsPanel(ctx);
}

export function digestAutoEnabled(chat: ChatRecord): boolean {
  return autoScheduleEnabled(chat.digestSchedule);
}

export function eventsAutoEnabled(chat: ChatRecord): boolean {
  return autoScheduleEnabled(chat.eventsSchedule);
}