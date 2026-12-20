import { GrammyError, type InlineKeyboard } from 'grammy';

import type { BotContext } from './context';

export function quoteReply(ctx: BotContext): {
  reply_parameters?: { message_id: number; allow_sending_without_reply: boolean };
} {
  if (!ctx.chat || ctx.chat.type === 'private') {
    return {};
  }
  const messageId = ctx.msg?.message_id;
  if (!messageId) {
    return {};
  }
  return {
    reply_parameters: {
      message_id: messageId,
      allow_sending_without_reply: true,
    },
  };
}

export async function replyHere(
  ctx: BotContext,
  text: string,
  extra?: NonNullable<Parameters<BotContext['reply']>[1]>,
): Promise<void> {
  await ctx.reply(text, { ...quoteReply(ctx), ...extra });
}

export async function deleteMessages(ctx: BotContext, ids: number[]): Promise<void> {
  const chatId = ctx.chat?.id;
  if (!chatId || ids.length === 0) {
    return;
  }
  for (const messageId of ids) {
    try {
      await ctx.api.deleteMessage(chatId, messageId);
    } catch (error) {
      const description = error instanceof GrammyError ? error.description.toLowerCase() : '';
      if (description.includes('message to delete not found') || description.includes("message can't be deleted")) {
        continue;
      }
      console.error('Не удалось удалить сообщение со списком событий', error);
    }
  }
}

export async function forgetDeleteList(ctx: BotContext): Promise<void> {
  const ids = ctx.session.deleteMessageIds ?? [];
  ctx.session.deleteMessageIds = undefined;
  await deleteMessages(ctx, ids);
}

export async function replyHtmlParts(
  ctx: BotContext,
  parts: string[],
  lastMarkup?: InlineKeyboard,
): Promise<number[]> {
  const ids: number[] = [];
  for (let index = 0; index < parts.length; index += 1) {
    const last = index === parts.length - 1;
    const sent = await ctx.reply(parts[index], {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: last ? lastMarkup : undefined,
    });
    ids.push(sent.message_id);
  }
  return ids;
}
