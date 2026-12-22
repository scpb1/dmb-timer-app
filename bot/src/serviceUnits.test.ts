import assert from 'node:assert/strict';
import test from 'node:test';

import { serviceMonthsStarsLine } from './bars';
import {
  calculateServiceWeekMonthUnits,
  calendarMonthParts,
  formatMonthsAndDays,
  formatWeeksAndDays,
} from './progress';

test('недели совпадают с календарными днями срока', () => {
  const enlistment = new Date(2026, 6, 8);
  const demobilization = new Date(2027, 6, 8);
  const now = new Date(2026, 11, 21);
  const units = calculateServiceWeekMonthUnits(enlistment, demobilization, now);
  assert.equal(units.totalWeeks, 52);
  assert.equal(units.totalMonths, 12);
  assert.equal(units.passedWeeks, 23);
  assert.ok(units.passedWeekDays > 0);
  assert.equal(units.fullMonthsPassed, 5);
  assert.ok(units.passedMonthDays > 0);
  assert.equal(units.monthPartialCurrent, true);
  assert.equal(formatWeeksAndDays(units.passedWeeks, units.passedWeekDays), '23 недели 5 дней');
});

test('звёзды месяцев: полные, текущий подчёркнутый, пустые', () => {
  const line = serviceMonthsStarsLine(12, 5, true);
  assert.ok(line.startsWith('★ ★ ★ ★ ★ <u>☆</u>'));
  assert.ok(line.endsWith('5/12'));
  const exact = serviceMonthsStarsLine(12, 5, false);
  assert.ok(exact.includes('★ ★ ★ ★ ★ ☆'));
  assert.ok(!exact.includes('<u>'));
});

test('календарные месяцы между датами', () => {
  const parts = calendarMonthParts(new Date(2026, 6, 8), new Date(2026, 11, 20));
  assert.equal(parts.months, 5);
  assert.equal(parts.days, 12);
  assert.equal(formatMonthsAndDays(parts.months, parts.days), '5 месяцев 12 дней');
});