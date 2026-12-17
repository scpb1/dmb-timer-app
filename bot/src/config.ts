import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
process.env.TZ = process.env.TZ?.trim() || 'Europe/Moscow';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`В bot/.env не задано ${name}`);
  }
  return value;
}

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function normalizeUsername(value: string): string {
  return value.replace(/^@/, '').toLowerCase();
}

function envFlag(name: string, fallback: boolean): boolean {
  const raw = optional(name)?.toLowerCase();
  if (!raw) {
    return fallback;
  }
  if (raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on') {
    return true;
  }
  if (raw === '0' || raw === 'false' || raw === 'no' || raw === 'off') {
    return false;
  }
  throw new Error(`${name} должен быть true или false`);
}

const adminChatRaw = optional('ADMIN_CHAT_ID');
const adminChatId = adminChatRaw ? Number(adminChatRaw) : undefined;

/**
 * Подписка на канал. Если переменная не задана, на сервере с NODE_ENV=production она требуется.
 * Локальный запуск без этой переменной подписку не проверяет.
 */
export const subscriptionRequired = envFlag('SUBSCRIPTION_REQUIRED', process.env.NODE_ENV === 'production');

export const config = {
  botToken: required('BOT_TOKEN'),
  channelUsername: normalizeUsername(optional('CHANNEL_USERNAME') ?? 'girly_ddd'),
  adminChatId,
  timezone: optional('TZ') ?? 'Europe/Moscow',
  /** Путь только для одноразового скрипта import-json. Сам бот store.json не читает. */
  dataFile: path.resolve(__dirname, '..', 'data', 'store.json'),
  databaseUrl: required('DATABASE_URL'),
  subscriptionRequired,
};

if (config.botToken.includes('сюда_токен')) {
  throw new Error('Вставь токен бота в bot/.env вместо заглушки');
}

if (config.adminChatId !== undefined && !Number.isFinite(config.adminChatId)) {
  throw new Error('ADMIN_CHAT_ID должен быть числом');
}

export const channelChatId = `@${config.channelUsername}`;
export const channelUrl = `https://t.me/${config.channelUsername}`;
