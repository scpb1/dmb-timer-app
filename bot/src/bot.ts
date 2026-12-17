import { sequentialize } from '@grammyjs/runner';
import { Bot, GrammyError, HttpError, session } from 'grammy';

import { guardPrivateSubscription, rememberAdmin, rememberPerson, replyAudienceCount } from './actors';
import { config } from './config';
import { emptySession, type BotContext } from './context';
import {
  leaveGroupDigest,
  onChatMember,
  onDigestHour,
  onDigestMode,
  onEventsHour,
  onListsSettingsAction,
  onMyChatMember,
  registerGroupMember,
  replyGroupCalendar,
  replyGroupNearest,
  showGroupActiveRoster,
  showGroupAllRoster,
  showGroupCalendarAll,
  showGroupHolidays,
  showGroupNearestAll,
  showGroupSummary,
  showListsSettings,
  showTerm,
} from './groupActions';
import { installApiPolish } from './liveCall';
import {
  onEventAdd,
  onEventAddAll,
  onEventBack,
  onEventCatalog,
  onEventDelete,
  onHolidaysCommand,
  showPrivateNearest,
} from './privateEvents';
import {
  onAuthor,
  onCancel,
  onCheckSubscription,
  onDeleteDataAsk,
  onDeleteDataConfirm,
  onFeedbackKind,
  onSettingsBack,
  onSettingsDates,
  onSettingsNames,
  onSettingsTimezone,
  onStart,
  onTimezonePick,
} from './privateProfile';
import { migrateChatId } from './store';
import { postgresSessionStorage } from './sessionStore';
import { handleText } from './textRouter';
import * as copy from './texts';

export function createBot(): Bot<BotContext> {
  const bot = new Bot<BotContext>(config.botToken, {
    client: { timeoutSeconds: 90 },
  });

  installApiPolish(bot);

  bot.use(
    sequentialize((ctx) => {
      const chatId = ctx.chat?.id;
      return chatId === undefined ? undefined : String(chatId);
    }),
  );

  bot.use(
    session({
      initial: emptySession,
      storage: postgresSessionStorage(),
      getSessionKey: (ctx) => {
        const chatId = ctx.chat?.id;
        const userId = ctx.from?.id;
        if (chatId === undefined || userId === undefined) {
          return undefined;
        }
        return `${chatId}:${userId}`;
      },
    }),
  );

  bot.use(async (ctx, next) => {
    const message = ctx.message;
    if (message && 'migrate_to_chat_id' in message && typeof message.migrate_to_chat_id === 'number') {
      await migrateChatId(message.chat.id, message.migrate_to_chat_id);
      return;
    }
    if (message && 'migrate_from_chat_id' in message && typeof message.migrate_from_chat_id === 'number') {
      await migrateChatId(message.migrate_from_chat_id, message.chat.id);
      return;
    }
    await next();
  });

  bot.use(async (ctx, next) => {
    await rememberAdmin(ctx);
    await rememberPerson(ctx);
    await next();
  });

  bot.command('howmany', replyAudienceCount);

  bot.command('start', onStart);

  bot.callbackQuery('check_sub', onCheckSubscription);

  bot.on('my_chat_member', onMyChatMember);
  bot.on('chat_member', onChatMember);

  bot.use(guardPrivateSubscription);

  bot.command(['mydmb', 'srok'], showTerm);
  bot.command('newdmb', registerGroupMember);
  bot.command('list_dmb', showGroupSummary);
  bot.command('list_members', showGroupActiveRoster);
  bot.command('list_all_members', showGroupAllRoster);
  bot.command('list_events', showGroupHolidays);
  bot.command('lists_settings', async (ctx) => {
    await showListsSettings(ctx, String(ctx.match ?? ''));
  });
  bot.command('next_event', async (ctx) => {
    if (ctx.chat?.type === 'private') {
      await showPrivateNearest(ctx);
      return;
    }
    await replyGroupNearest(ctx, { kind: 'self' });
  });
  bot.command('list_next_events', showGroupNearestAll);
  bot.command(['list_month_events', 'calendar'], async (ctx) => {
    await showGroupCalendarAll(ctx);
  });
  bot.command('month_events', async (ctx) => {
    if (ctx.chat?.type === 'private') {
      await ctx.reply(copy.groupFeatureOnly());
      return;
    }
    await replyGroupCalendar(ctx, { kind: 'self' });
  });
  bot.command('out_dmb', leaveGroupDigest);

  bot.callbackQuery(/^digest:/, async (ctx) => {
    await onDigestMode(ctx, ctx.callbackQuery.data.slice('digest:'.length));
  });
  bot.callbackQuery(/^digest_hour:/, async (ctx) => {
    await onDigestHour(ctx, ctx.callbackQuery.data.slice('digest_hour:'.length));
  });
  bot.callbackQuery(/^lists_settings:/, async (ctx) => {
    await onListsSettingsAction(ctx, ctx.callbackQuery.data.slice('lists_settings:'.length));
  });
  bot.callbackQuery(/^events_hour:/, async (ctx) => {
    await onEventsHour(ctx, ctx.callbackQuery.data.slice('events_hour:'.length));
  });

  bot.command('prazdniki', onHolidaysCommand);
  bot.command('author', onAuthor);
  bot.command('cancel', onCancel);

  bot.callbackQuery(/^fb:/, async (ctx) => {
    await onFeedbackKind(ctx, ctx.callbackQuery.data.slice(3));
  });
  bot.callbackQuery('event:add', onEventAdd);
  bot.callbackQuery('event:catalog', onEventCatalog);
  bot.callbackQuery('settings:names', onSettingsNames);
  bot.callbackQuery('settings:dates', onSettingsDates);
  bot.callbackQuery('settings:timezone', onSettingsTimezone);
  bot.callbackQuery(/^tz:/, async (ctx) => {
    await onTimezonePick(ctx, ctx.callbackQuery.data.slice(3));
  });
  bot.callbackQuery('settings:delete_data', onDeleteDataAsk);
  bot.callbackQuery('settings:delete_confirm', onDeleteDataConfirm);
  bot.callbackQuery('settings:back', onSettingsBack);
  bot.callbackQuery('event:add_all', onEventAddAll);
  bot.callbackQuery('event:delete', onEventDelete);
  bot.callbackQuery('event:back', onEventBack);

  bot.on('message:text', handleText);

  bot.catch(async (error) => {
    const ctx = error.ctx;
    console.error(`Ошибка в обновлении ${ctx.update.update_id}`);
    if (error.error instanceof GrammyError) {
      console.error('Grammy:', error.error.description);
    } else if (error.error instanceof HttpError) {
      console.error('Сеть:', error.error);
    } else {
      console.error(error.error);
    }
    try {
      if (ctx.callbackQuery) {
        await ctx.answerCallbackQuery({ text: 'Не получилось, нажми ещё раз' });
      } else if (ctx.chat && ctx.msg?.text) {
        await ctx.reply('Не получилось, напиши ещё раз');
      }
    } catch (replyError) {
      console.error('Не смогла ответить про ошибку', replyError);
    }
  });

  return bot;
}
