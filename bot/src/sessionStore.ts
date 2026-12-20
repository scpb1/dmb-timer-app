import type { SessionData, Step } from './context';
import { query } from './db';

const STEPS = new Set<Step>([
  'none',
  'enlistment',
  'demobilization',
  'feedback_text',
  'event_pick',
  'event_custom',
  'event_date',
  'event_delete',
  'event_delete_confirm',
  'event_edit',
  'event_edit_value',
  'names',
  'service_dates',
  'timezone',
]);

export function postgresSessionStorage(): {
  read: (key: string) => Promise<SessionData | undefined>;
  write: (key: string, value: SessionData) => Promise<void>;
  delete: (key: string) => Promise<void>;
} {
  return {
    async read(key) {
      const result = await query<{ value: SessionData }>('SELECT value FROM bot_sessions WHERE key = $1', [key]);
      const value = result.rows[0]?.value;
      if (!value || typeof value !== 'object' || typeof value.step !== 'string' || !STEPS.has(value.step as Step)) {
        return undefined;
      }
      return value;
    },
    async write(key, value) {
      await query(
        `
        INSERT INTO bot_sessions (key, value, updated_at)
        VALUES ($1, $2::jsonb, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
        `,
        [key, JSON.stringify(value)],
      );
    },
    async delete(key) {
      await query('DELETE FROM bot_sessions WHERE key = $1', [key]);
    },
  };
}
