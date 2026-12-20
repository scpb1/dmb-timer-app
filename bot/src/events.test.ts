import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays } from 'date-fns';

import {
  buildDisplayEvents,
  emptyEvents,
  eventsOnDate,
  normalizeEvents,
  parseEventWhen,
  savedEventDate,
} from './events';
import { parseRussianMonthName } from './mention';

process.env.BOT_TOKEN ||= 'test-token';
process.env.DATABASE_URL ||= 'postgres://localhost:5432/girly_test';

test('парсер кладёт ддд и дпп во внутренние kind', () => {
  assert.deepEqual(parseEventWhen('100 ддд'), { kind: 'ddd', days: 100 });
  assert.deepEqual(parseEventWhen('100ддд'), { kind: 'ddd', days: 100 });
  assert.deepEqual(parseEventWhen('50 дпп'), { kind: 'dpp', days: 50 });
  const enlistment = new Date(2025, 0, 1);
  const demobilization = addDays(enlistment, 365);
  const when = parseEventWhen('100 ддд');
  assert.ok(when && when.kind !== 'date');
  const date = savedEventDate(
    { id: 'x', name: 'Тест', kind: when.kind, days: when.days },
    enlistment,
    demobilization,
  );
  assert.ok(date);
});

test('битое поле не стирает соседние события', () => {
  const normalized = normalizeEvents({
    customEvents: [{ id: 'a', name: 'Отпуск', kind: 'date', date: '2025-06-01' }],
    hiddenCatalogIds: [],
    catalogDates: {},
  });
  assert.equal(normalized.customEvents.length, 1);
  assert.equal(normalized.customEvents[0]?.name, 'Отпуск');
});

test('номера удаления читаются через пробел и запятую', async () => {
  const { parseEventNumbers } = await import('./texts');
  assert.deepEqual(parseEventNumbers('1 2 3'), [1, 2, 3]);
  assert.deepEqual(parseEventNumbers('1, 2, 3'), [1, 2, 3]);
  assert.deepEqual(parseEventNumbers('1, 15, 18'), [1, 15, 18]);
  assert.equal(parseEventNumbers('1-3'), null);
});

test('два своих события с одним именем оба видны', () => {
  const enlistment = new Date(2025, 0, 1);
  const demobilization = addDays(enlistment, 365);
  const storage = {
    ...emptyEvents(),
    customEvents: [
      { id: '1', name: 'Отпуск', kind: 'date' as const, date: '2025-03-01' },
      { id: '2', name: 'Отпуск', kind: 'date' as const, date: '2025-04-01' },
    ],
  };
  const names = buildDisplayEvents(storage, enlistment, demobilization, new Date(2025, 0, 15)).filter(
    (event) => event.name === 'Отпуск',
  );
  assert.equal(names.length, 2);
});

test('события на день не путают даты присяги разных людей', () => {
  const enlistment = new Date(2025, 0, 1);
  const demobilization = addDays(enlistment, 365);
  const day = new Date(2025, 5, 1);
  const first = { ...emptyEvents(), catalogDates: { k07: '2025-06-01' }, addedCatalogIds: ['k07'] };
  const second = { ...emptyEvents(), catalogDates: { k07: '2025-07-01' }, addedCatalogIds: ['k07'] };
  assert.ok(eventsOnDate(first, enlistment, demobilization, day).includes('Присяга'));
  assert.ok(!eventsOnDate(second, enlistment, demobilization, day).includes('Присяга'));
});

test('прошедший месяц календаря открывает следующий год', () => {
  const december = new Date(2026, 11, 20);
  const january = parseRussianMonthName('январь', december);
  assert.ok(january);
  assert.equal(january.getFullYear(), 2027);
  assert.equal(january.getMonth(), 0);
});
