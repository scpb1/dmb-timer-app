import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, differenceInCalendarDays } from 'date-fns';

import { catalogDate, defaultEventNames } from './events';
import { KNOWN_EVENTS } from './knownEvents';
import { escapeHtml } from './mention';
import { fromIsoDay, serviceSpanAllowed } from './progress';

process.env.BOT_TOKEN ||= 'test-token';
process.env.DATABASE_URL ||= 'postgres://localhost:5432/girly_test';

test('битая дата не становится Invalid Date', () => {
  assert.equal(fromIsoDay('нет'), null);
  assert.equal(fromIsoDay('2024-02-31'), null);
  assert.ok(fromIsoDay('2024-02-29'));
});

test('срок короче дня и длиннее 800 дней не принимается', () => {
  const enlistment = new Date(2024, 0, 1);
  assert.equal(serviceSpanAllowed(enlistment, enlistment), false);
  assert.equal(serviceSpanAllowed(enlistment, addDays(enlistment, 547)), true);
  assert.equal(serviceSpanAllowed(enlistment, addDays(enlistment, 801)), false);
});

test('проценты каталога считаются от длины срока', () => {
  const half = KNOWN_EVENTS.find((item) => item.id === 'k82');
  const equator = KNOWN_EVENTS.find((item) => item.id === 'k33');
  assert.ok(half && equator);
  const enlistment = new Date(2024, 0, 1);
  const year = addDays(enlistment, 365);
  const long = addDays(enlistment, 547);
  const halfYear = catalogDate(half, enlistment, year);
  const halfLong = catalogDate(half, enlistment, long);
  const equatorLong = catalogDate(equator, enlistment, long);
  assert.ok(halfYear && halfLong && equatorLong);
  assert.equal(differenceInCalendarDays(halfYear, enlistment), Math.floor(365 * 0.5));
  assert.equal(differenceInCalendarDays(halfLong, enlistment), Math.floor(547 * 0.5));
  assert.equal(halfLong.getTime(), equatorLong.getTime());
});

test('огромный срок не раздувает автоматические события', () => {
  const enlistment = new Date(2020, 0, 1);
  const names = defaultEventNames(enlistment, addDays(enlistment, 5000));
  assert.deepEqual(names, ['Призыв', 'Дембель']);
});

test('длинная html-строка не обрывается внутри тега, час 0 остаётся полуночью', async () => {
  const { fitHtmlLine, packMessages } = await import('./digest');
  const { digestTimeMsk } = await import('./texts');
  const line = `<b>${'я'.repeat(500)}</b>`;
  const fitted = fitHtmlLine(line, 80);
  assert.ok(fitted.length <= 80);
  assert.equal((fitted.match(/<b>/g) ?? []).length, (fitted.match(/<\/b>/g) ?? []).length);
  const packed = packMessages([`<b>Аня &amp; Ко</b>`, 'вторая строка']);
  assert.ok(packed[0].includes('&amp;'));
  assert.equal(digestTimeMsk(0), '00:00 МСК');
  assert.equal(digestTimeMsk(13), '13:00 МСК');
});

test('имя с символами разметки экранируется', () => {
  assert.equal(escapeHtml('мила <3 & Co'), 'мила &lt;3 &amp; Co');
});
