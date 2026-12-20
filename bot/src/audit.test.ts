import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, differenceInCalendarDays } from 'date-fns';

import {
  addCalendarMonthsClamped,
  availableCatalogEvents,
  buildDisplayEvents,
  catalogDate,
  catalogIdFromStartPayload,
  catalogLineHint,
  catalogMessages,
  emptyEvents,
  formatCatalogLine,
  withCatalogDisabled,
  withCatalogEnabled,
} from './events';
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
  const ten = KNOWN_EVENTS.find((item) => item.id === 'k09');
  const equator = KNOWN_EVENTS.find((item) => item.id === 'k33');
  assert.ok(ten && equator);
  const enlistment = new Date(2024, 0, 1);
  const year = addDays(enlistment, 365);
  const long = addDays(enlistment, 547);
  const tenYear = catalogDate(ten, enlistment, year);
  const equatorLong = catalogDate(equator, enlistment, long);
  assert.ok(tenYear && equatorLong);
  assert.equal(differenceInCalendarDays(tenYear, enlistment), Math.floor(365 * 0.1));
  assert.equal(differenceInCalendarDays(equatorLong, enlistment), Math.floor(547 / 2));
});

test('каталог не дублирует 200 ддд и считает доли от срока', () => {
  const enlistment = new Date(2024, 0, 1);
  const demobilization = addDays(enlistment, 365);
  const names = buildDisplayEvents(emptyEvents(), enlistment, demobilization).map((event) => event.name);
  assert.ok(names.includes('200 дней до дембеля'));
  assert.equal(names.filter((name) => name === '200 дней до дембеля' || name === '200 ддд').length, 1);
  assert.ok(!KNOWN_EVENTS.some((item) => item.name === '50%' || item.name === '25%' || item.name === '75%'));
  const quarter = KNOWN_EVENTS.find((item) => item.id === 'k21');
  assert.ok(quarter);
  const long = addDays(enlistment, 547);
  const quarterDate = catalogDate(quarter, enlistment, long);
  assert.ok(quarterDate);
  assert.equal(differenceInCalendarDays(quarterDate, enlistment), Math.floor(547 * 0.25));
});

test('удалённое событие каталога возвращается в список других', () => {
  const enlistment = new Date(2024, 0, 1);
  const demobilization = addDays(enlistment, 365);
  const hidden = withCatalogDisabled(emptyEvents(), 'k48');
  const standing = buildDisplayEvents(hidden, enlistment, demobilization).map((event) => event.name);
  const other = availableCatalogEvents(hidden, enlistment, demobilization).map((item) => item.name);
  assert.ok(!standing.includes('100 дней до дембеля'));
  assert.ok(other.includes('100 дней до дембеля'));
  const restored = withCatalogEnabled(hidden, 'k48');
  assert.ok(
    buildDisplayEvents(restored, enlistment, demobilization).some((event) => event.name === '100 дней до дембеля'),
  );
  assert.ok(!availableCatalogEvents(restored, enlistment, demobilization).some((item) => item.id === 'k48'));
});

test('месяц службы держит число призыва, в коротком месяце – последний день', () => {
  const enlistment = new Date(2024, 0, 31);
  const first = addCalendarMonthsClamped(enlistment, 1);
  const march = addCalendarMonthsClamped(enlistment, 2);
  assert.equal(first.getMonth(), 1);
  assert.equal(first.getDate(), 29);
  assert.equal(march.getMonth(), 2);
  assert.equal(march.getDate(), 31);
  const eighth = new Date(2024, 0, 8);
  const twelfth = addCalendarMonthsClamped(eighth, 11);
  assert.equal(twelfth.getDate(), 8);
});

test('ссылка /start добавляет событие по id', () => {
  assert.equal(catalogIdFromStartPayload('ce_k32'), 'k32');
  assert.equal(catalogIdFromStartPayload('ce_k79'), 'k21');
  assert.equal(catalogIdFromStartPayload('ce_нет'), undefined);
});

test('в других событиях нет «доля срока», а дни в скобках только если имя само не говорит', () => {
  const poker = KNOWN_EVENTS.find((item) => item.id === 'k02');
  const threeFifty = KNOWN_EVENTS.find((item) => item.id === 'k04');
  const fiftyService = KNOWN_EVENTS.find((item) => item.id === 'k12');
  const fivePercent = KNOWN_EVENTS.find((item) => item.id === 'k77');
  const quarter = KNOWN_EVENTS.find((item) => item.id === 'k21');
  const vodka = KNOWN_EVENTS.find((item) => item.id === 'k58');
  assert.ok(poker && threeFifty && fiftyService && fivePercent && quarter && vodka);
  assert.equal(catalogLineHint(poker), '7 дней после призыва');
  assert.equal(catalogLineHint(threeFifty), null);
  assert.equal(catalogLineHint(fiftyService), null);
  assert.equal(catalogLineHint(fivePercent), null);
  assert.equal(catalogLineHint(quarter), null);
  assert.equal(catalogLineHint(vodka), '50 дней до дембеля');
  assert.equal(formatCatalogLine(poker, undefined, 1), '1. <b>Малая кочерга</b> (7 дней после призыва)');
  assert.equal(formatCatalogLine(threeFifty, undefined, 2), '2. <b>350 дней до дембеля</b>');
  assert.equal(formatCatalogLine(fivePercent, undefined, 15), '15. <b>5%</b>');
  const enlistment = new Date(2024, 0, 1);
  const demobilization = addDays(enlistment, 365);
  const catalog = catalogMessages(availableCatalogEvents(emptyEvents(), enlistment, demobilization));
  const text = catalog.parts.join('\n');
  assert.ok(text.includes('1. '));
  assert.ok(!text.includes('доля срока'));
  assert.ok(text.includes('Несколько номеров можно через запятую или пробел, например 1, 15, 18'));
});

test('огромный срок не раздувает автоматические события', () => {
  const enlistment = new Date(2020, 0, 1);
  const names = buildDisplayEvents(emptyEvents(), enlistment, addDays(enlistment, 5000)).map((event) => event.name);
  assert.deepEqual(names, ['Призыв', 'Дембель']);
});

test('поздравление с событием подчёркивает дату и ставит ссылку на девушку', async () => {
  const { digestHolidayIntro, digestHolidayJoinHint, digestHolidayPersonLine } = await import('./texts');
  const intro = digestHolidayIntro(new Date('2026-12-20T12:00:00+03:00'));
  assert.equal(intro, 'Сегодня <u><b>20 декабря 2026</b></u>, а я поздравляю с новой отметкой! 🤍');
  assert.equal(
    digestHolidayPersonLine(
      { telegramId: 42, userName: 'Соня', partnerName: 'Вадим', firstName: 'Соня' },
      '200 дней до дембеля',
    ),
    '<a href="tg://user?id=42">Соня и Вадим</a> празднуют <b>200 дней до дембеля</b>',
  );
  assert.equal(
    digestHolidayJoinHint(),
    '<i>Чтобы получать поздравления, напиши команду <code>Новый таймер</code> или /newdmb</i>',
  );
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

test('парсер настроек понимает частоту и режим ддд', async () => {
  const { parseTimerSettingsCommand } = await import('./timerSettingsParse');
  assert.deepEqual(parseTimerSettingsCommand('Частота сводки 10'), {
    action: 'digest_schedule',
    schedule: { kind: 'interval', intervalDays: 10, weekday: 1, monthDay: 1 },
  });
  assert.deepEqual(parseTimerSettingsCommand('Частота поздравлений понедельник'), {
    action: 'events_schedule',
    schedule: { kind: 'weekday', intervalDays: 1, weekday: 1, monthDay: 1 },
  });
  assert.deepEqual(parseTimerSettingsCommand('Режим ддд по таймеру'), { action: 'ddd_mode', mode: 'timer' });
  assert.equal(parseTimerSettingsCommand('Настройки ⚙️')?.action, 'show');
});

test('в сводке режим «как в ддд» не добавляет лишний календарный день', async () => {
  const { buildDigestRows } = await import('./digest');
  const now = new Date(2025, 0, 1, 12, 0, 0);
  const calendarToday = new Date(2025, 0, 1);
  const user = {
    telegramId: 1,
    username: null,
    firstName: 'Аня',
    userName: 'Аня',
    partnerName: '',
    enlistmentDate: '2024-01-01',
    demobilizationDate: '2025-07-19',
    timeZone: 'Europe/Moscow',
    events: emptyEvents(),
    createdAt: '',
    updatedAt: '',
  };
  const calendarRows = buildDigestRows([user], calendarToday, 'calendar', now);
  const timerRows = buildDigestRows([user], calendarToday, 'timer', now);
  assert.equal(calendarRows[0]?.sort, 199);
  assert.equal(timerRows[0]?.sort, 198);
});
