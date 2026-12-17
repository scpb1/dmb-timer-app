import { run } from '@grammyjs/runner';

import { syncJoinedChats } from './audience';
import { createBot } from './bot';
import { config } from './config';
import { closePool, ensureDatabase } from './db';
import { digestFitEstimate, startGroupScheduler, stopGroupScheduler } from './digest';
import { startMembershipSweep, stopMembershipSweep } from './membership';
import { backfillChatPresenceDates, seedKnownEvents, stripAtFromUsernames } from './store';
import { DIGEST_HOUR } from './time';

async function main(): Promise<void> {
  await ensureDatabase();
  await seedKnownEvents();
  const cleaned = await stripAtFromUsernames();
  if (cleaned > 0) {
    console.log(`Убрала @ в начале у ${cleaned} имён`);
  }
  await backfillChatPresenceDates();
  const bot = createBot();
  await bot.init();

  await bot.api.setMyCommands(
    [
      { command: 'start', description: 'Начать и проверить подписку' },
      { command: 'mydmb', description: 'Сколько прошло и осталось' },
      { command: 'prazdniki', description: 'События' },
      { command: 'author', description: 'Написать автору' },
      { command: 'cancel', description: 'Отменить текущий шаг' },
    ],
    { scope: { type: 'all_private_chats' } },
  );

  await bot.api.setMyCommands(
    [
      { command: 'mydmb', description: 'Твой срок службы' },
      { command: 'newdmb', description: 'Встать в сводку беседы' },
      { command: 'list_dmb', description: 'Ближайшие дембеля' },
      { command: 'list_members', description: 'Участники сводки по призывам' },
      { command: 'list_all_members', description: 'Все участники сводки по призывам' },
      { command: 'list_events', description: 'События на сегодня' },
      { command: 'lists_settings', description: 'Настройки автосводки и событий' },
      { command: 'next_event', description: 'Ближайшее событие' },
      { command: 'list_next_events', description: 'Ближайшие события всех' },
      { command: 'month_events', description: 'Мои события на месяц' },
      { command: 'list_month_events', description: 'Все события на месяц' },
      { command: 'out_dmb', description: 'Выйти из сводки чата' },
    ],
    { scope: { type: 'all_group_chats' } },
  );

  const fit = digestFitEstimate();
  console.log(`Канал для подписки: @${config.channelUsername}`);
  console.log(
    config.subscriptionRequired
      ? 'Проверка подписки на канал включена'
      : 'Проверка подписки выключена (SUBSCRIPTION_REQUIRED)',
  );
  console.log(
    config.adminChatId !== undefined
      ? `Отзывы уходят на telegram id ${config.adminChatId}`
      : 'ADMIN_CHAT_ID не задан, очередь отзывов некому отдать',
  );
  console.log(
    `Сводка бесед в ${DIGEST_HOUR}:00 по Москве. В одно сообщение влезает примерно ${fit.typicalUsers} человек, если имя короткое.`,
  );
  console.log('Не закрывай это окно – бот жив, пока программа запущена.');
  console.log(`Бот запущен как @${bot.botInfo.username}`);

  startGroupScheduler(bot.api);
  startMembershipSweep(bot.api);
  void syncJoinedChats(bot.api)
    .then((audience) => {
      console.log(
        `Людей в базе ${audience.users}. Групп, где бот есть, ${audience.groupsNow}. Не проверила ${audience.unknown}.`,
      );
    })
    .catch((error: unknown) => {
      console.error('Не сверила, в каких беседах бот есть', error);
    });

  const runner = run(bot, {
    runner: {
      fetch: {
        allowed_updates: ['message', 'callback_query', 'my_chat_member', 'chat_member'],
      },
    },
  });

  let stopping = false;
  const shutdown = (signal: string): void => {
    if (stopping) {
      console.error(`Повторный ${signal}, выхожу сразу`);
      process.exit(1);
    }
    stopping = true;
    console.log(`Останавливаюсь по ${signal}`);
    void (async () => {
      await stopGroupScheduler();
      await stopMembershipSweep();
      await runner.stop();
      await closePool();
      process.exit(0);
    })().catch((error: unknown) => {
      console.error('Не остановилась чисто', error);
      process.exit(1);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  const pending = runner.task();
  if (!pending) {
    throw new Error('Бот не начал принимать сообщения');
  }
  await pending;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
