import { GrammyError } from 'grammy';
import type { Api } from 'grammy';

import { sleep } from './sleep';

/** Не чаще двадцати фоновых проверок в минуту. Пачка getChatMember ловит 429 на весь токен, и тогда молчит даже «ддд». */
const GAP_MS = 3_000;

let tail: Promise<unknown> = Promise.resolve();
let lastAt = 0;

export function retryAfterSec(error: unknown): number | null {
  if (!(error instanceof GrammyError) || error.error_code !== 429) {
    return null;
  }
  const value = error.parameters.retry_after;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Только сверка состава и «бот ещё в чате».
 * Ответы людям сюда не ставятся: пауза retry_after останавливает эту очередь, а не приём сообщений.
 */
export function paced<T>(run: () => Promise<T>): Promise<T> {
  const job = tail.then(async () => {
    const wait = Math.max(0, lastAt + GAP_MS - Date.now());
    if (wait > 0) {
      await sleep(wait);
    }
    for (;;) {
      try {
        const value = await run();
        lastAt = Date.now();
        return value;
      } catch (error) {
        lastAt = Date.now();
        const sec = retryAfterSec(error);
        if (sec === null) {
          throw error;
        }
        console.error(`Telegram ограничил фоновую проверку, пауза ${sec} с`);
        await sleep(sec * 1000);
      }
    }
  });
  tail = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

export function pacedGetChatMember(
  api: Api,
  chatId: number,
  userId: number,
): ReturnType<Api['getChatMember']> {
  return paced(() => api.getChatMember(chatId, userId));
}