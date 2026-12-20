import { Client, Pool, types, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

import { config } from './config';
import { MOSCOW_TIME_ZONE, TIME_ZONE_CHOICES } from './time';

types.setTypeParser(20, (value) => {
  const asNumber = Number(value);
  return Number.isSafeInteger(asNumber) ? asNumber : value;
});

export type DbClient = PoolClient;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_meta (
  key text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  telegram_id bigint PRIMARY KEY,
  username text,
  first_name text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  partner_name text NOT NULL DEFAULT '',
  enlistment_date text,
  demobilization_date text,
  time_zone text NOT NULL DEFAULT 'Europe/Moscow',
  events jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS users_username_idx
  ON users (lower(regexp_replace(coalesce(username, ''), '^@', '')));

CREATE TABLE IF NOT EXISTS chats (
  chat_id bigint PRIMARY KEY,
  title text NOT NULL,
  mode text NOT NULL,
  custom_days integer NOT NULL,
  digest_hour integer NOT NULL,
  digest_minute integer NOT NULL DEFAULT 0,
  digest_schedule_kind text NOT NULL DEFAULT 'interval',
  digest_interval_days integer NOT NULL DEFAULT 1,
  digest_weekday integer NOT NULL DEFAULT 1,
  digest_month_day integer NOT NULL DEFAULT 1,
  events_hour integer NOT NULL,
  events_minute integer NOT NULL DEFAULT 0,
  events_schedule_kind text NOT NULL DEFAULT 'interval',
  events_interval_days integer NOT NULL DEFAULT 1,
  events_weekday integer NOT NULL DEFAULT 1,
  events_month_day integer NOT NULL DEFAULT 1,
  digest_days_mode text NOT NULL DEFAULT 'calendar',
  last_digest_on text,
  last_holiday_on text,
  last_milestone_on text,
  last_tomorrow_on text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  bot_present boolean NOT NULL DEFAULT true,
  added_at timestamptz,
  removed_at timestamptz
);

ALTER TABLE chats ADD COLUMN IF NOT EXISTS bot_present boolean NOT NULL DEFAULT true;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS added_at timestamptz;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS removed_at timestamptz;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS digest_days_mode text NOT NULL DEFAULT 'calendar';
ALTER TABLE chats ADD COLUMN IF NOT EXISTS digest_minute integer NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS digest_schedule_kind text NOT NULL DEFAULT 'interval';
ALTER TABLE chats ADD COLUMN IF NOT EXISTS digest_interval_days integer NOT NULL DEFAULT 1;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS digest_weekday integer NOT NULL DEFAULT 1;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS digest_month_day integer NOT NULL DEFAULT 1;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS events_minute integer NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS events_schedule_kind text NOT NULL DEFAULT 'interval';
ALTER TABLE chats ADD COLUMN IF NOT EXISTS events_interval_days integer NOT NULL DEFAULT 1;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS events_weekday integer NOT NULL DEFAULT 1;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS events_month_day integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS chat_members (
  chat_id bigint NOT NULL REFERENCES chats(chat_id) ON DELETE CASCADE ON UPDATE CASCADE,
  telegram_id bigint NOT NULL,
  position integer NOT NULL,
  PRIMARY KEY (chat_id, telegram_id)
);

CREATE INDEX IF NOT EXISTS chat_members_telegram_idx
  ON chat_members (telegram_id);

CREATE TABLE IF NOT EXISTS chat_sent_notices (
  chat_id bigint NOT NULL REFERENCES chats(chat_id) ON DELETE CASCADE ON UPDATE CASCADE,
  day text NOT NULL,
  kind text NOT NULL,
  notice_key text NOT NULL,
  PRIMARY KEY (chat_id, day, kind, notice_key)
);

CREATE TABLE IF NOT EXISTS pending_feedback (
  id bigserial PRIMARY KEY,
  from_id bigint NOT NULL,
  from_name text NOT NULL,
  from_username text,
  kind text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS bot_sessions (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL
);
`;

function sqlTimeZoneId(zone: string): string {
  if (!/^[A-Za-z0-9_+\-/]+$/.test(zone)) {
    throw new Error(`Некорректный часовой пояс ${zone}`);
  }
  return zone;
}

let pool: Pool | null = null;
let ensuring: Promise<void> | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
    pool.on('error', (error) => {
      console.error('Postgres оборвал простаивающее соединение', error);
    });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  const current = pool;
  pool = null;
  ensuring = null;
  if (current) {
    await current.end();
  }
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Не откатила транзакцию', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

function databaseName(connectionString: string): { database: string; maintenance: string } {
  const url = new URL(connectionString);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)) {
    throw new Error('Имя базы в DATABASE_URL может содержать только буквы, цифры и _');
  }
  url.pathname = '/postgres';
  return { database, maintenance: url.toString() };
}

function isMissingDatabase(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '3D000';
}

async function createDatabase(connectionString: string): Promise<void> {
  const { database, maintenance } = databaseName(connectionString);
  const client = new Client({ connectionString: maintenance });
  await client.connect();
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${database}`);
      console.log(`Создана база ${database}`);
    }
  } finally {
    await client.end();
  }
}

const CHAT_SCHEDULE_MIGRATED = 'chat_schedule_migrated_v1';

async function migrateChatSchedules(client: DbClient): Promise<void> {
  const flag = await client.query<{ value: string }>('SELECT value FROM app_meta WHERE key = $1', [
    CHAT_SCHEDULE_MIGRATED,
  ]);
  if (flag.rows[0]) {
    return;
  }
  await client.query(`
    UPDATE chats SET
      digest_schedule_kind = CASE WHEN mode = 'never' THEN 'never' ELSE 'interval' END,
      digest_interval_days = CASE
        WHEN mode = 'never' THEN 1
        WHEN mode = 'daily' THEN 1
        WHEN mode = 'weekly' THEN 7
        WHEN mode = 'monthly' THEN 30
        WHEN mode = 'custom' THEN custom_days
        ELSE 1
      END,
      events_schedule_kind = CASE WHEN mode = 'never' THEN 'never' ELSE 'interval' END,
      events_interval_days = CASE
        WHEN mode = 'never' THEN 1
        WHEN mode = 'daily' THEN 1
        WHEN mode = 'weekly' THEN 7
        WHEN mode = 'monthly' THEN 30
        WHEN mode = 'custom' THEN custom_days
        ELSE 1
      END
  `);
  await client.query('INSERT INTO app_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [
    CHAT_SCHEDULE_MIGRATED,
    new Date().toISOString(),
  ]);
}

async function connectable(connectionString: string): Promise<void> {
  const client = new Client({ connectionString });
  await client.connect();
  await client.end();
}

async function ensureDatabaseOnce(): Promise<void> {
  try {
    await connectable(config.databaseUrl);
  } catch (error) {
    if (!isMissingDatabase(error)) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Не подключилась к Postgres. ${message}`);
    }
    await createDatabase(config.databaseUrl);
  }

  const client = await getPool().connect();
  try {
    await client.query(SCHEMA_SQL);
    await migrateChatSchedules(client);
    await applyTimeZones(client);
    warnIfRemoteWithoutSsl(config.databaseUrl);
  } finally {
    client.release();
  }
}

async function applyTimeZones(client: PoolClient): Promise<void> {
  const moscow = sqlTimeZoneId(MOSCOW_TIME_ZONE);
  const allowed = TIME_ZONE_CHOICES.map((zone) => sqlTimeZoneId(zone.id));
  await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS time_zone text');
  await client.query(
    `
    UPDATE users
    SET time_zone = $1
    WHERE time_zone IS NULL
       OR btrim(time_zone) = ''
       OR NOT (time_zone = ANY($2::text[]))
    `,
    [moscow, allowed],
  );
  await client.query(`ALTER TABLE users ALTER COLUMN time_zone SET DEFAULT '${moscow}'`);
  await client.query('ALTER TABLE users ALTER COLUMN time_zone SET NOT NULL');

  await client.query('ALTER TABLE chats ADD COLUMN IF NOT EXISTS time_zone text');
  await client.query(
    `
    UPDATE chats
    SET time_zone = $1
    WHERE time_zone IS NULL
       OR btrim(time_zone) = ''
       OR NOT (time_zone = ANY($2::text[]))
    `,
    [moscow, allowed],
  );
  await client.query(`ALTER TABLE chats ALTER COLUMN time_zone SET DEFAULT '${moscow}'`);
  await client.query('ALTER TABLE chats ALTER COLUMN time_zone SET NOT NULL');
}

function warnIfRemoteWithoutSsl(connectionString: string): void {
  let host = '';
  let protocol = '';
  try {
    const url = new URL(connectionString);
    host = url.hostname;
    protocol = url.protocol;
    const ssl = url.searchParams.get('sslmode');
    const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (!local && ssl !== 'require' && ssl !== 'verify-full' && ssl !== 'verify-ca' && protocol !== 'socket:') {
      console.warn('DATABASE_URL указывает не на этот компьютер и без sslmode. Для удалённой базы добавь sslmode=require');
    }
  } catch {
    console.warn('Не разобрала DATABASE_URL, чтобы проверить sslmode');
  }
}

export function ensureDatabase(): Promise<void> {
  if (!ensuring) {
    ensuring = ensureDatabaseOnce().catch((error: unknown) => {
      ensuring = null;
      throw error;
    });
  }
  return ensuring;
}
