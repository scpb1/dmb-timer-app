import { Bot, type Context } from 'grammy';

import { stripParagraphEndPeriods } from './paragraphs';

const LIVE_CALL_MS = 15_000;

export type LiveSignal = NonNullable<Parameters<Context['api']['getChatMember']>[2]>;

const OUTGOING_TEXT = new Set(['sendMessage', 'editMessageText', 'answerCallbackQuery']);
const OUTGOING_CAPTION = new Set([
  'sendPhoto',
  'sendAudio',
  'sendDocument',
  'sendVideo',
  'sendAnimation',
  'sendVoice',
  'editMessageCaption',
]);

export function liveSignal(): LiveSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIVE_CALL_MS);
  timer.unref();
  return controller.signal as LiveSignal;
}

interface FloodBody {
  ok: boolean;
  error_code?: number;
  parameters?: { retry_after?: number };
}

function isFloodBody(result: unknown): result is FloodBody {
  return typeof result === 'object' && result !== null && 'ok' in result;
}

export function logFlood(method: string, result: unknown): void {
  if (!isFloodBody(result)) {
    return;
  }
  if (result.ok || result.error_code !== 429) {
    return;
  }
  const sec = result.parameters?.retry_after;
  console.error(
    typeof sec === 'number'
      ? `Telegram ограничил ${method}, просит подождать ${sec} с`
      : `Telegram ограничил ${method}`,
  );
}

export function installApiPolish<C extends Context>(bot: Bot<C>): void {
  bot.api.config.use(async (prev, method, payload, signal) => {
    if (OUTGOING_TEXT.has(method) && 'text' in payload && typeof payload.text === 'string') {
      payload.text = stripParagraphEndPeriods(payload.text);
    }
    if (OUTGOING_CAPTION.has(method) && 'caption' in payload && typeof payload.caption === 'string') {
      payload.caption = stripParagraphEndPeriods(payload.caption);
    }
    const result = await prev(method, payload, signal);
    logFlood(method, result);
    return result;
  });
}
