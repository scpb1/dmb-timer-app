import assert from 'node:assert/strict';
import test from 'node:test';

import { isMonthDayMatch, scheduleFiresOnDay, normalizeAutoSchedule } from './chatSchedule';

test('31-е в феврале срабатывает в последний день месяца', () => {
  const feb2025 = new Date(2025, 1, 28);
  assert.equal(isMonthDayMatch(31, feb2025), true);
  assert.equal(isMonthDayMatch(29, feb2025), true);
  assert.equal(isMonthDayMatch(31, new Date(2025, 1, 27)), false);
});

test('интервал сводки не чаще заданных дней', () => {
  const schedule = normalizeAutoSchedule({ kind: 'interval', intervalDays: 3, weekday: 1, monthDay: 1 });
  const today = new Date(2025, 0, 10);
  assert.equal(scheduleFiresOnDay(schedule, today, '2025-01-07', '2025-01-10'), true);
  assert.equal(scheduleFiresOnDay(schedule, today, '2025-01-08', '2025-01-10'), false);
});