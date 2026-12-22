import { addDays, differenceInCalendarDays, format, startOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';

import { withLead, withOneSlot, withThanks, withTrail } from './address';
import { serviceMonthsStarsLine, starsLine } from './bars';
import { channelUrl, subscriptionRequired } from './config';
import {
  EVENT_NAME_MAX_LENGTH,
  buildDisplayEvents,
  availableCatalogEvents,
  catalogMessages,
  eventsInCalendarMonth,
  eventsOnDate,
  findNextUpcomingEvent,
  formatEventLine,
  formatSameDayEventLine,
  groupDisplayEventsByDay,
  joinEventNames,
  type DisplayEvent,
} from './events';
import { TELEGRAM_MESSAGE_LIMIT } from './limits';
import { autoScheduleEnabled, formatClock, scheduleSummaryLine } from './chatSchedule';
import { coupleHtml, coupleLinkHtml, escapeHtml, personHtml, userLinkHtml } from './mention';
import {
  calculateServiceProgress,
  calculateServiceWeekMonthUnits,
  formatClockLines,
  formatDays,
  formatHumanDate,
  formatMonthsAndDays,
  formatWeeksAndDays,
  fromIsoDay,
  inflectCount,
  passedHeading,
  remainingHeading,
  serviceTimeBreakdowns,
  type TimeBreakdown,
} from './progress';
import type { AudienceSnapshot, ChatRecord, DigestDaysMode, DigestMode, FeedbackKind, UserRecord } from './store';
import {
  DIGEST_HOUR,
  moscowCalendarToday,
  moscowNow,
  mskOffsetFromTimeZone,
  mskOffsetLabel,
  timeZoneLabel,
  zonedNow,
  zonedToday,
} from './time';

export const BTN = {
  subscribe: 'Подписаться на канал',
  checkSub: 'Проверить подписку',
  term: '🪖 Срок службы',
  holidays: '📍 События',
  author: '✍🏻 Написать автору',
  dates: '⚙️ Настройки',
  cancel: 'Отмена',
  days365: '365 дней',
  days547: '547 дней',
  addEvent: 'Добавить событие',
  addAllEvents: 'Добавить все события',
  otherEvents: 'Посмотреть другие события',
  deleteEvent: 'Удалить событие',
  editEvent: 'Изменить событие',
  addOath: 'Присяга',
  addGraduation: 'Выпускной',
  addNames: 'Новые имена',
  changeDates: 'Новые даты',
  changeTimezone: 'Часовой пояс',
  deleteAllData: 'Удалить все данные',
  deleteAllDataConfirm: 'Да, удалить всё',
  back: 'Назад',
} as const;

export const NAME_MAX_LENGTH = 80;

export const FEEDBACK_TEXT_LIMIT = 3500;

export function greeting(firstName: string): string {
  const name = escapeHtml(firstName.trim() || 'друг');
  const channel = channelQuotedLink();
  return [
    `Привет, ${name}! 🤍`,
    '',
    'Я твоя подружка до заветного дембеля. С моей помощью ты можешь:',
    '– узнать сколько дней прошло с призыва и сколько дней осталось до дембеля,',
    '– отметить армейские события,',
    '– и ещё кое-что находится в разработке.',
    '',
    `Моя создательница – автор канала ${channel}. Там она рассказывает, как разрабатывает мобильное приложение для подсчёта дней армии.`,
    '',
    '✍🏻 Если у тебя есть идеи, пожелания, критика – пиши мне, я ей обязательно передам!',
    '',
    `❗Подпишись на канал ${channel}, чтобы мы могли общаться.`,
    ...(subscriptionRequired
      ? []
      : [
          '',
          boldUnderlineText(
            [
              'БОТ В РЕЖИМЕ ТЕСТИРОВАНИЯ, ПОДПИСКА НЕ ТРЕБУЕТСЯ',
              'Если бот молчит, нажми на кнопку «Проверить подписку»',
            ].join('\n'),
          ),
        ]),
  ].join('\n');
}

export function needSubscription(userName?: string): string {
  return withLead(
    'Похоже, подписки ещё нет. Подпишись на канал «Девичья служба» и нажми «Проверить подписку» ещё раз 🤍',
    userName,
  );
}

export function subscriptionOk(userName?: string): string {
  return withThanks('Супер! Есть подписка, спасибо!', userName);
}

export function subscriptionCheckLater(userName?: string): string {
  return withLead(
    'Не могу проверить подписку. Если ты уже подписана, напиши /start чуть позже. Я ещё учусь 🤍',
    userName,
  );
}

export function subscriptionCheckNeedsAdmin(userName?: string): string {
  return withLead('Не могу проверить подписку. Бот должен быть админом канала «Девичья служба».', userName);
}

export function groupSubscriptionCheckFailed(): string {
  return 'Не могу проверить подписку. Напиши мне в личку /start.';
}

export function askEnlistment(userName?: string): string {
  return withLead('Чтобы считать дни, напиши дату призыва в формате ДД.ММ.ГГГГ:', userName);
}

export function askDemobilization(userName?: string): string {
  return withLead(
    'Теперь напиши дату дембеля – тоже в формате ДД.ММ.ГГГГ, либо выбери количество дней ниже:',
    userName,
  );
}

export function badDate(userName?: string): string {
  return withLead('Не получилось прочитать дату. Напиши так: ДД.ММ.ГГГГ', userName);
}

export function serviceTooLong(userName?: string): string {
  return withLead('Срок длиннее 800 дней я не беру. Напиши другую дату или выбери кнопку.', userName);
}

export function demobilizationBeforeEnlistment(userName?: string): string {
  return withLead(
    'Дата дембеля должна быть позже даты призыва. Напиши другую дату или выбери срок кнопкой.',
    userName,
  );
}

export function needDates(userName?: string): string {
  return withLead('Сначала укажи даты службы. Без них я не могу считать дни.', userName);
}

export function cancelled(): string {
  return 'Ок, отменила.';
}

function formatDotDate(date: Date): string {
  return format(date, 'dd.MM.yyyy');
}

function boldText(text: string): string {
  return `<b>${escapeHtml(text)}</b>`;
}

function boldUnderlineText(text: string): string {
  return `<b><u>${escapeHtml(text)}</u></b>`;
}

function channelQuotedLink(): string {
  return `«<a href="${channelUrl}">Девичья служба</a>»`;
}

function codeText(text: string): string {
  return `<code>${escapeHtml(text)}</code>`;
}

function timeBlock(label: string, breakdown: TimeBreakdown): string[] {
  return [`${boldText(label)}: ${formatDays(breakdown.days)}`, '', ...formatClockLines(breakdown)];
}

function passedRemainingUnitLines(
  passedLabel: string,
  remainingLabel: string,
  passedText: string,
  remainingText: string,
): string[] {
  return [
    `${boldText(passedLabel)}: ${passedText}`,
    `${boldText(remainingLabel)}: ${remainingText}`,
  ];
}

function serviceUnitsEnvelope(
  user: UserRecord,
  now: Date,
  timeZone: string,
  buildActive: (
    dates: string,
    units: ReturnType<typeof calculateServiceWeekMonthUnits>,
    today: Date,
  ) => string[],
): string | null {
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return needDates(user.userName);
  }
  const clock = zonedNow(timeZone, now);
  const today = zonedToday(timeZone, now);
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  if (!enlistment || !demobilization) {
    return needDates(user.userName);
  }
  const dates = `${formatDotDate(enlistment)} – ${formatDotDate(demobilization)}`;
  const units = calculateServiceWeekMonthUnits(enlistment, demobilization, clock);
  return buildActive(dates, units, today).join('\n');
}

function formatNextEventNameAndTiming(event: DisplayEvent, today: Date): {
  name: string;
  date: string;
  delta: number;
} {
  const name = escapeHtml(event.name.trim() || event.name);
  const date = escapeHtml(format(event.date, 'd MMMM yyyy', { locale: ru }));
  const delta = differenceInCalendarDays(startOfDay(event.date), startOfDay(today));
  return { name, date, delta };
}

/** Строка события для списка участников (без подписи «Ближайшее»). */
function formatNextEventListItem(event: DisplayEvent, today: Date): string {
  const { name, date, delta } = formatNextEventNameAndTiming(event, today);
  if (delta === 0) {
    return `<b>${name}</b> (сегодня, ${date})`;
  }
  if (delta === 1) {
    return `<b>${name}</b> (завтра, ${date})`;
  }
  if (delta > 1) {
    return `<b>${name}</b> – через ${formatDays(delta)} (${date})`;
  }
  return `<b>${name}</b> (${date})`;
}

export function formatNextEventTeaser(event: DisplayEvent, today: Date): string {
  const { name, date, delta } = formatNextEventNameAndTiming(event, today);
  if (delta === 0) {
    return `📍 Сегодня: <b>${name}</b> (${date})`;
  }
  if (delta === 1) {
    return `📍 Завтра: <b>${name}</b> (${date})`;
  }
  if (delta > 1) {
    return `📍 Ближайшее событие: <b>${name}</b> – через ${formatDays(delta)} (${date})`;
  }
  return `📍 Ближайшее событие: <b>${name}</b> (${date})`;
}

function appendNextEventLine(lines: string[], user: UserRecord, today: Date): void {
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return;
  }
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  const next = findNextUpcomingEvent(user.events, enlistment, demobilization, today);
  if (!next) {
    return;
  }
  lines.push('', formatNextEventTeaser(next, today));
}

function termTitle(emoji: string, title: string, subjectHtml?: string): string {
  const line = `${emoji} ${boldText(title)}`;
  return subjectHtml ? `${line} ${subjectHtml}` : line;
}

export function termMessage(
  user: UserRecord,
  now = new Date(),
  subjectHtml?: string,
  timeZone: string = user.timeZone,
): string {
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return needDates(user.userName);
  }

  const clock = zonedNow(timeZone, now);
  const today = zonedToday(timeZone, now);
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  if (!enlistment || !demobilization) {
    return needDates(user.userName);
  }
  const progress = calculateServiceProgress(enlistment, demobilization, clock);
  const { passed, remaining } = serviceTimeBreakdowns(
    enlistment,
    demobilization,
    clock,
    progress.phase,
  );
  const percent =
    progress.phase === 'before' ? 0 : progress.phase === 'after' ? 100 : progress.progressPercent;
  const dates = `${formatDotDate(enlistment)} – ${formatDotDate(demobilization)}`;

  if (progress.phase === 'before') {
    const lines = [termTitle('💔', 'Служба скоро', subjectHtml), ''];
    if (progress.daysUntilStart === 1) {
      lines.push('Завтра призыв', '');
    }
    lines.push(...timeBlock('До призыва осталось', remaining));
    appendNextEventLine(lines, user, today);
    return lines.join('\n');
  }

  if (progress.phase === 'after') {
    const lines = [termTitle('🎖️', 'Служба завершена!', subjectHtml), '', dates, '', starsLine(percent), ''];
    if (progress.daysAfterEnd === 0) {
      lines.push('Сегодня дембель', '');
    }
    lines.push(...timeBlock('Прошло с дембеля', passed));
    return lines.join('\n');
  }

  const lines = [termTitle('🪖', 'Срок службы', subjectHtml), '', dates, '', starsLine(percent), ''];

  if (progress.daysPassed === 0) {
    lines.push('Сегодня призыв', '');
  }

  const remainingLabel = remainingHeading(remaining.days);
  lines.push(...timeBlock(passedHeading(passed.days), passed), '', ...timeBlock(remainingLabel, remaining));
  if (progress.daysLeft === 1) {
    lines.push('Завтра дембель');
  }
  appendNextEventLine(lines, user, today);
  return lines.join('\n');
}

export function weeksMessage(
  user: UserRecord,
  now = new Date(),
  subjectHtml?: string,
  timeZone: string = user.timeZone,
): string {
  return (
    serviceUnitsEnvelope(user, now, timeZone, (dates, units, today) => {
      const passedLabel = passedHeading(units.passedWeeks);
      const remainingLabel = remainingHeading(units.leftWeeks);

      if (units.phase === 'before') {
        const lines = [termTitle('💔', 'Служба скоро', subjectHtml), ''];
        if (units.daysUntilStart === 1) {
          lines.push('Завтра призыв', '');
        }
        lines.push(
          ...passedRemainingUnitLines(
            passedLabel,
            'До призыва осталось',
            formatWeeksAndDays(0, 0),
            formatWeeksAndDays(units.leftWeeks, units.leftWeekDays),
          ),
        );
        appendNextEventLine(lines, user, today);
        return lines;
      }

      if (units.phase === 'after') {
        const lines = [
          termTitle('🎖️', 'Служба завершена!', subjectHtml),
          '',
          dates,
          '',
          `${units.passedWeeks}/${units.totalWeeks}`,
          '',
        ];
        if (units.daysAfterEnd === 0) {
          lines.push('Сегодня дембель', '');
        }
        lines.push(
          ...passedRemainingUnitLines(
            'Прошло с дембеля',
            remainingLabel,
            formatWeeksAndDays(units.passedWeeks, units.passedWeekDays),
            formatWeeksAndDays(0, 0),
          ),
        );
        return lines;
      }

      const lines = [
        termTitle('🪖', 'Недели службы', subjectHtml),
        '',
        dates,
        '',
        `${units.passedWeeks}/${units.totalWeeks}`,
        '',
        ...passedRemainingUnitLines(
          passedLabel,
          remainingLabel,
          formatWeeksAndDays(units.passedWeeks, units.passedWeekDays),
          formatWeeksAndDays(units.leftWeeks, units.leftWeekDays),
        ),
      ];
      if (units.daysPassed === 0) {
        lines.push('', 'Сегодня призыв');
      }
      if (units.daysLeft === 1) {
        lines.push('Завтра дембель');
      }
      appendNextEventLine(lines, user, today);
      return lines;
    }) ?? needDates(user.userName)
  );
}

export function monthsMessage(
  user: UserRecord,
  now = new Date(),
  subjectHtml?: string,
  timeZone: string = user.timeZone,
): string {
  return (
    serviceUnitsEnvelope(user, now, timeZone, (dates, units, today) => {
      const passedLabel = passedHeading(units.fullMonthsPassed);
      const remainingLabel = remainingHeading(units.monthsLeft);
      const stars = serviceMonthsStarsLine(units.totalMonths, units.fullMonthsPassed, units.monthPartialCurrent);

      if (units.phase === 'before') {
        const lines = [termTitle('💔', 'Служба скоро', subjectHtml), ''];
        if (units.daysUntilStart === 1) {
          lines.push('Завтра призыв', '');
        }
        lines.push(
          ...passedRemainingUnitLines(
            passedLabel,
            'До призыва осталось',
            formatMonthsAndDays(0, 0),
            formatMonthsAndDays(units.monthsLeft, units.leftMonthDays),
          ),
        );
        appendNextEventLine(lines, user, today);
        return lines;
      }

      if (units.phase === 'after') {
        const lines = [termTitle('🎖️', 'Служба завершена!', subjectHtml), '', dates, '', stars, ''];
        if (units.daysAfterEnd === 0) {
          lines.push('Сегодня дембель', '');
        }
        lines.push(
          ...passedRemainingUnitLines(
            'Прошло с дембеля',
            remainingLabel,
            formatMonthsAndDays(units.fullMonthsPassed, 0),
            formatMonthsAndDays(0, 0),
          ),
        );
        return lines;
      }

      const lines = [
        termTitle('🪖', 'Месяцы службы', subjectHtml),
        '',
        dates,
        '',
        stars,
        '',
        ...passedRemainingUnitLines(
          passedLabel,
          remainingLabel,
          formatMonthsAndDays(units.fullMonthsPassed, units.passedMonthDays),
          formatMonthsAndDays(units.monthsLeft, units.leftMonthDays),
        ),
      ];
      if (units.daysPassed === 0) {
        lines.push('', 'Сегодня призыв');
      }
      if (units.daysLeft === 1) {
        lines.push('Завтра дембель');
      }
      appendNextEventLine(lines, user, today);
      return lines;
    }) ?? needDates(user.userName)
  );
}

export function eventsMessages(user: UserRecord, now = new Date()): string[] {
  const today = zonedToday(user.timeZone, now);
  const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
  const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
  const events = buildDisplayEvents(user.events, enlistment, demobilization, today);

  const lines = [`📍 ${boldText('События')}`];
  if (!enlistment || !demobilization) {
    lines.push(
      '',
      escapeHtml('Сначала поставь даты службы. Тогда появятся призыв, дембель и остальные события срока.'),
    );
  } else if (events.length === 0) {
    lines.push('', escapeHtml('На оставшийся срок событий нет.'));
  } else {
    for (const event of events) {
      lines.push('', formatEventLine(event, today));
    }
  }
  return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
}

function packLines(lines: string[], limit: number): string[] {
  const parts: string[] = [];
  let current = '';
  for (const line of lines) {
    const piece = line.length > limit ? line.slice(0, limit) : line;
    const next = current ? `${current}\n${piece}` : piece;
    if (current && next.length > limit) {
      parts.push(current);
      current = piece;
      continue;
    }
    current = next;
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

export function knownEventsMessages(user: UserRecord, botUsername?: string): string[] {
  const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
  const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
  return catalogMessages(availableCatalogEvents(user.events, enlistment, demobilization), botUsername).parts;
}

export function askCustomEvent(): string {
  return [
    boldText('Добавить событие'),
    '',
    'Напиши мне название, а строкой ниже дату в формате ДД.ММ.ГГГГ или X ддд или X дпп',
    '',
    `${boldText('Пример:')}`,
    'Название твоего события',
    '01.01.2001 / 100 ддд / 300 дпп',
  ].join('\n');
}

export function unknownEvent(userName?: string): string {
  return withLead(
    'Я не знаю такого события, напиши название ещё раз. Либо мы можем создать индивидуальное событие 🤍',
    userName,
  );
}

export function eventAdded(name: string): string {
  return `Добавила «${name}» 🤍`;
}

export function eventsAdded(names: string[]): string {
  if (names.length === 1 && names[0]) {
    return eventAdded(names[0]);
  }
  return `Добавила ${names.map((name) => `«${name}»`).join(', ')} 🤍`;
}

export function eventAlreadyThere(name: string): string {
  return `«${name}» уже есть.`;
}

export function eventOutsideService(userName?: string): string {
  return withLead(
    'Событие можно поставить только с дня призыва по день дембеля. Даты за этими границами я не беру.',
    userName,
  );
}

export function eventDateUnresolved(userName?: string): string {
  return withLead('Не получилось поставить событие на этот день. Проверь дату службы и напиши ещё раз.', userName);
}

export function eventsAllAdded(count: number): string {
  return `Добавила ${count} ${inflectCount(count, 'событие', 'события', 'событий')} 🤍`;
}

export function eventsAllNone(): string {
  return 'Новых событий нет. Они уже стоят, либо их день попадает на призыв, на дембель или за эти даты.';
}

export function badEventInput(userName?: string): string {
  return withLead(
    `Название не длиннее ${EVENT_NAME_MAX_LENGTH} символов. Дату напиши так: ДД.ММ.ГГГГ или 50 ддд или 100 дпп.`,
    userName,
  );
}

export function needServiceDates(userName?: string): string {
  return withLead(
    'Сначала поставь даты службы. Без них я не пойму, на какой день ставить событие.',
    userName,
  );
}

export function deleteEventsMessages(events: DisplayEvent[], now = moscowCalendarToday()): string[] {
  const lines = [`📍 ${boldText('Удаление события')}`];
  events.forEach((event, index) => {
    lines.push('', `${index + 1}. ${formatEventLine(event, now)}`);
  });
  lines.push('', escapeHtml('Напиши номер. Можно несколько через запятую или пробел.'));
  return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
}

/** Номера из сообщения. Запятая, пробел и точка с запятой разделяют числа. */
export function parseEventNumbers(input: string): number[] | null {
  const parts = input
    .trim()
    .split(/[,;\s]+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return null;
  }
  const numbers: number[] = [];
  const seen = new Set<number>();
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      return null;
    }
    const value = Number(part);
    if (!Number.isSafeInteger(value) || value < 1) {
      return null;
    }
    if (seen.has(value)) {
      continue;
    }
    seen.add(value);
    numbers.push(value);
  }
  return numbers.length > 0 ? numbers : null;
}

export function badEventNumbers(userName?: string): string {
  return withLead(
    'Не поняла номер. Напиши цифру из списка. Несколько можно через запятую или пробел: 1, 2, 3',
    userName,
  );
}

export function confirmDeleteEvents(names: string[]): string {
  return `Удалить ${names.map((name) => `«${name}»`).join(', ')}? Напиши да или нет`;
}

export function deleteCancelled(): string {
  return 'Ок, ничего не удаляла';
}

export function askEditEventNumber(): string {
  return 'Напиши номер своего события из списка. Призыв и дембель менять нельзя';
}

export function askEditEventValue(name: string): string {
  return `Сейчас «${name}». Напиши новое название, а строкой ниже дату: ДД.ММ.ГГГГ или X ддд или X дпп. Можно прислать только дату`;
}

export function eventEdited(name: string): string {
  return `Записала «${name}» 🤍`;
}

export function eventsOutsideNewSpan(names: string[]): string {
  return `После новых дат эти события больше не входят в срок и пропали из списка: ${names.map((name) => `«${name}»`).join(', ')}. Их можно удалить или поставить заново`;
}

export function askKnownEventDate(name: string): string {
  return `${name} я знаю. Напиши дату в формате ДД.ММ.ГГГГ`;
}

export function nothingToDelete(userName?: string): string {
  return withLead('Пока нечего удалять.', userName);
}

export function eventRemoved(name: string): string {
  return `Удалила событие «${name}».`;
}

export function eventsRemoved(names: string[]): string {
  return names.map((name) => eventRemoved(name)).join('\n');
}

export function settingsMessage(user?: UserRecord, now = new Date()): string {
  const clock = user ? zonedNow(user.timeZone, now) : moscowNow(now);
  const lines = [`⚙️ ${boldText('Настройки')}`, ''];
  const status = user ? settingsStatusLine(user, clock) : null;
  if (status) {
    lines.push(status, '');
  }
  if (user) {
    lines.push(`Часовой пояс – ${escapeHtml(timeZoneLabel(user.timeZone))}`, '');
  }
  lines.push('Хочешь изменить данные?');
  return lines.join('\n');
}

export function deleteAllDataConfirm(userName?: string): string {
  return withLead(
    'Удалю имена, даты службы и события. Пара исчезнет из сводок всех бесед. Это нельзя отменить. Точно удалить?',
    userName,
  );
}

export function deleteAllDataDone(userName?: string): string {
  return withLead('Готово, все данные удалила 🤍', userName);
}

function settingsStatusLine(user: UserRecord, now: Date): string | null {
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return null;
  }

  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  if (!enlistment || !demobilization) {
    return null;
  }
  const progress = calculateServiceProgress(enlistment, demobilization, now);
  const address = escapeHtml(capitalizeWord(user.userName.trim() || 'милая'));
  const loved = partnerPhrase(user.partnerName);
  const enlistmentLabel = formatHumanDate(enlistment);
  const demobilizationLabel = formatHumanDate(demobilization);

  if (progress.phase === 'before') {
    return `${address}, ${loved} уйдёт в армию ${enlistmentLabel}.`;
  }
  if (progress.phase === 'after') {
    return `${address}, ${loved} окончил службу ${demobilizationLabel}.`;
  }
  return `${address}, ${loved} в армии с ${enlistmentLabel} до ${demobilizationLabel}.`;
}

function partnerPhrase(partnerName: string): string {
  const name = partnerName.trim();
  return name ? `твой любимый ${escapeHtml(name)}` : 'твой любимый';
}

function capitalizeWord(word: string): string {
  const trimmed = word.trim();
  if (!trimmed) {
    return trimmed;
  }
  return trimmed.charAt(0).toLocaleUpperCase('ru') + trimmed.slice(1);
}

export function askNames(userName?: string): string {
  return withLead('Напиши оба имени через косую черту – твоё имя / имя любимого', userName);
}

export function askServiceDates(userName?: string): string {
  return withLead(
    'Напиши даты призыва и дембеля в таком виде: дата призыва / дата дембеля. Формат даты вот такой: ДД.ММ.ГГГГ',
    userName,
  );
}

export function askTimezone(userName?: string): string {
  return withLead(
    'Даты записала. Теперь выбери часовой пояс – по нему я пойму, какой у тебя сегодня день',
    userName,
  );
}

export function askTimezoneSettings(user: UserRecord): string {
  return withLead(
    `Сейчас стоит ${timeZoneLabel(user.timeZone)}. Выбери другой кнопкой ниже`,
    user.userName,
  );
}

export function timezoneSaved(timeZone: string): string {
  return `Записала часовой пояс – ${timeZoneLabel(timeZone)} 🤍`;
}

export function timezonePickButton(userName?: string): string {
  return withLead('Часовой пояс выбирается кнопкой ниже', userName);
}

export function badNames(userName?: string): string {
  return withLead('Напиши оба имени через /. Например, твоё имя / имя любимого', userName);
}

export function namesIncomplete(userName?: string): string {
  return withLead('Нужны оба имени – твоё и имя любимого', userName);
}

export function namesTooLong(userName?: string): string {
  return withLead(`Каждое имя не длиннее ${NAME_MAX_LENGTH} символов.`, userName);
}

export function namesSaved(userName: string, partnerName: string): string {
  const own = userName.trim();
  const loved = partnerName.trim();
  return `Записала: ${escapeHtml(own)} / ${escapeHtml(loved)} 🤍`;
}

export function badServiceDates(userName?: string): string {
  return withLead('Напиши так: ДД.ММ.ГГГГ / ДД.ММ.ГГГГ', userName);
}

export function splitSlashPair(input: string): { left: string; right: string } | null {
  const index = input.indexOf('/');
  if (index === -1) {
    return null;
  }
  return {
    left: input.slice(0, index).trim(),
    right: input.slice(index + 1).trim(),
  };
}

export function askFeedbackKind(userName?: string): string {
  return withTrail(`✍🏻 ${boldText('Написать автору')}\n\nЧто хочешь передать автору?`, userName);
}

export function askFeedbackText(userName?: string): string {
  return withLead('Теперь напиши, что хочешь сказать:', userName);
}

export function feedbackTooLong(userName?: string): string {
  return withLead(`Слишком длинно. Уложись в ${FEEDBACK_TEXT_LIMIT} символов.`, userName);
}

export function feedbackReply(kind: FeedbackKind | string, userName?: string): string {
  switch (kind) {
    case 'liked':
      return likedReply(userName);
    case 'annoys':
      return annoysReply(userName);
    case 'bug':
      return bugReply(userName);
    case 'idea':
      return ideaReply(userName);
    default:
      return 'Передала 🤍';
  }
}

function likedReply(userName?: string): string {
  const plain = 'Рада, что тебе понравилось! Я уже передала весточку счастья создательнице 🤍';
  return withOneSlot(userName, plain, [
    (v) => `${v.lead}, рада, что тебе понравилось! Я уже передала весточку счастья создательнице 🤍`,
    (v) => `Рада, что тебе понравилось, ${v.mid}! Я уже передала весточку счастья создательнице 🤍`,
    (v) => `Рада, что тебе понравилось! ${v.lead}, я уже передала весточку счастья создательнице 🤍`,
    (v) => `Рада, что тебе понравилось! Я уже передала весточку счастья создательнице, ${v.mid} 🤍`,
  ]);
}

function annoysReply(userName?: string): string {
  const plain =
    'Создательница подумает, как можно это исправить. Спасибо, что говоришь об этом! Это важно 🤍';
  return withOneSlot(userName, plain, [
    (v) =>
      `${v.lead}, создательница подумает, как можно это исправить. Спасибо, что говоришь об этом! Это важно 🤍`,
    (v) =>
      `Создательница подумает, как можно это исправить, ${v.mid}. Спасибо, что говоришь об этом! Это важно 🤍`,
    (v) =>
      `Создательница подумает, как можно это исправить. ${v.lead}, спасибо, что говоришь об этом! Это важно 🤍`,
    (v) =>
      `Создательница подумает, как можно это исправить. Спасибо, что говоришь об этом, ${v.mid}! Это важно 🤍`,
  ]);
}

function bugReply(userName?: string): string {
  const plain =
    'Упс! Я очень рада, что ты сказала об этом. Ты помогаешь делать приложение лучше! Твоё сообщение доставлено 🤍';
  return withOneSlot(userName, plain, [
    (v) =>
      `${v.lead}, упс! Я очень рада, что ты сказала об этом. Ты помогаешь делать приложение лучше! Твоё сообщение доставлено 🤍`,
    (v) =>
      `Упс! ${v.lead}, я очень рада, что ты сказала об этом. Ты помогаешь делать приложение лучше! Твоё сообщение доставлено 🤍`,
    (v) =>
      `Упс! Я очень рада, что ты сказала об этом, ${v.mid}. Ты помогаешь делать приложение лучше! Твоё сообщение доставлено 🤍`,
    (v) =>
      `Упс! Я очень рада, что ты сказала об этом. ${v.lead}, ты помогаешь делать приложение лучше! Твоё сообщение доставлено 🤍`,
    (v) =>
      `Упс! Я очень рада, что ты сказала об этом. Ты помогаешь делать приложение лучше! ${v.lead}, твоё сообщение доставлено 🤍`,
    (v) =>
      `Упс! Я очень рада, что ты сказала об этом. Ты помогаешь делать приложение лучше! Твоё сообщение доставлено, ${v.mid} 🤍`,
  ]);
}

function ideaReply(userName?: string): string {
  const plain = 'Крутая идея! Спасибо за помощь и твой светлый ум. Я уже передала 🤍';
  return withOneSlot(userName, plain, [
    (v) => `${v.lead}, крутая идея! Спасибо за помощь и твой светлый ум. Я уже передала 🤍`,
    (v) => `Крутая идея! ${v.lead}, спасибо за помощь и твой светлый ум. Я уже передала 🤍`,
    (v) => `Крутая идея! Спасибо за помощь и твой светлый ум, ${v.mid}. Я уже передала 🤍`,
    (v) => `Крутая идея! Спасибо за помощь и твой светлый ум. ${v.lead}, я уже передала 🤍`,
    (v) => `Крутая идея! Спасибо за помощь и твой светлый ум. Я уже передала, ${v.mid} 🤍`,
  ]);
}

function feedbackLead(kind: FeedbackKind | string, who: string): string {
  switch (kind) {
    case 'liked':
      return `${who} зашло:`;
    case 'annoys':
      return `${who} бесит:`;
    case 'bug':
      return `${who} сообщает о баге:`;
    case 'idea':
      return `${who} предлагает идею:`;
    default:
      return `${who} пишет:`;
  }
}

function unknownUserLabel(kind: FeedbackKind | string): string {
  switch (kind) {
    case 'liked':
      return 'Неопознанному пользователю';
    case 'annoys':
      return 'Неопознанного пользователя';
    default:
      return 'Неопознанный пользователь';
  }
}

function feedbackActor(input: {
  fromUsername: string | null;
  fromId: number;
  kind: FeedbackKind | string;
}): string {
  const id = escapeHtml(String(input.fromId));
  const username = input.fromUsername?.replace(/^@/, '').trim();
  if (username) {
    return `@${escapeHtml(username)} (id ${id})`;
  }
  return `${unknownUserLabel(input.kind)} (id ${id})`;
}

export function formatFeedbackForAdmin(input: {
  fromName: string;
  fromUsername: string | null;
  fromId: number;
  kind: FeedbackKind | string;
  text: string;
}): string {
  const who = feedbackActor(input);
  return [
    `‼️ ${boldText('Новое сообщение')}`,
    '',
    feedbackLead(input.kind, who),
    '',
    `<blockquote>${escapeHtml(input.text.trim())}</blockquote>`,
  ].join('\n');
}

export function digestTimeMsk(hour: number = DIGEST_HOUR): string {
  const truncated = Math.trunc(hour);
  const safe = Number.isFinite(truncated) ? Math.min(23, Math.max(0, truncated)) : DIGEST_HOUR;
  return `${String(safe).padStart(2, '0')}:00 МСК`;
}

export function digestHourHint(hour: number): string {
  const label = digestTimeMsk(hour);
  if (Math.trunc(hour) === 0) {
    return `${label}. Час 0 значит сразу после полуночи`;
  }
  return label;
}

export function nearestEventMessage(user: UserRecord, today = zonedToday(user.timeZone)): string | null {
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return null;
  }
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  const next = findNextUpcomingEvent(user.events, enlistment, demobilization, today);
  if (!next) {
    return null;
  }
  return formatNextEventTeaser(next, today);
}

export function nearestEventForPersonMessage(
  user: UserRecord,
  timeZone: string = user.timeZone,
  now = new Date(),
): string {
  const today = zonedToday(timeZone, now);
  const name = personHtml(user);
  const line = nearestEventMessage(user, today);
  if (!line) {
    return `${boldText(name)}\n\nНа срок службы ближайших событий не осталось`;
  }
  return `${boldText(name)}\n\n${line}`;
}

export function groupNearestEventsMessage(
  users: UserRecord[],
  timeZone: string,
  now = new Date(),
): string[] {
  const lines: string[] = [`📍 ${boldText('Ближайшие события участников чата')}`, ''];
  const rows: string[] = [];
  const today = zonedToday(timeZone, now);
  for (const user of users) {
    if (!user.enlistmentDate || !user.demobilizationDate) {
      continue;
    }
    const enlistment = fromIsoDay(user.enlistmentDate);
    const demobilization = fromIsoDay(user.demobilizationDate);
    const next = findNextUpcomingEvent(user.events, enlistment, demobilization, today);
    if (!next) {
      continue;
    }
    rows.push(`${coupleHtml(user)}: ${formatNextEventListItem(next, today)}`);
  }
  rows.sort((a, b) => a.localeCompare(b, 'ru'));
  if (rows.length === 0) {
    lines.push('На срок службы ближайших событий не осталось');
    return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
  }
  lines.push(...rows);
  return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
}

function calendarMonthTitle(monthAnchor: Date): string {
  return format(monthAnchor, 'LLLL yyyy', { locale: ru });
}

function coupleBoldUnderlineHtml(user: { userName: string; partnerName: string; firstName: string }): string {
  return `<b><u>${coupleHtml(user)}</u></b>`;
}

function calendarMonthEventsForUser(user: UserRecord, monthAnchor: Date, today: Date): DisplayEvent[] {
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return [];
  }
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  return eventsInCalendarMonth(user.events, enlistment, demobilization, monthAnchor, today);
}

function formatCalendarMonthEventLine(group: { date: Date; names: string[] }, today: Date): string {
  const when = escapeHtml(format(group.date, 'd MMMM', { locale: ru }));
  const title = escapeHtml(joinEventNames(group.names.map((name) => name.trim() || name)));
  const past = startOfDay(group.date).getTime() < startOfDay(today).getTime();
  const check = past ? ' ✅' : '';
  return `${when} – ${title}${check}`;
}

function calendarGroupBlockForUser(user: UserRecord, monthAnchor: Date, today: Date): string[] {
  const events = groupDisplayEventsByDay(calendarMonthEventsForUser(user, monthAnchor, today));
  if (events.length === 0) {
    return [];
  }
  const head = `${coupleHtml(user)}:`;
  const body = events.map((group) => `  ${formatCalendarMonthEventLine(group, today)}`);
  return [head, ...body, ''];
}

export function calendarMonthForPersonMessage(
  user: UserRecord,
  timeZone: string = user.timeZone,
  monthAnchor?: Date,
  now = new Date(),
): string[] {
  const today = zonedToday(timeZone, now);
  const anchor = monthAnchor ?? today;
  const monthTitle = calendarMonthTitle(anchor);
  const monthEsc = escapeHtml(monthTitle);
  const header = `🪖 События пары ${coupleBoldUnderlineHtml(user)} на ${monthEsc}:`;
  if (!user.enlistmentDate || !user.demobilizationDate) {
    return packLines([header, '', 'Сначала поставь даты службы в личке'], TELEGRAM_MESSAGE_LIMIT);
  }
  const events = groupDisplayEventsByDay(calendarMonthEventsForUser(user, anchor, today));
  const lines = [header, ''];
  if (events.length === 0) {
    lines.push(`В ${monthTitle.toLocaleLowerCase('ru')} событий нет`);
  } else {
    lines.push(...events.map((group) => formatCalendarMonthEventLine(group, today)));
  }
  return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
}

export function groupCalendarMonthMessage(
  users: UserRecord[],
  timeZone: string,
  monthAnchor?: Date,
  now = new Date(),
): string[] {
  const today = zonedToday(timeZone, now);
  const anchor = monthAnchor ?? today;
  const monthTitle = calendarMonthTitle(anchor);
  const monthEsc = escapeHtml(monthTitle);
  const lines: string[] = [`🪖 События участников чата на ${monthEsc}:`, ''];
  const blocks: string[][] = [];
  for (const user of users) {
    const block = calendarGroupBlockForUser(user, anchor, today);
    if (block.length === 0) {
      continue;
    }
    blocks.push(block);
  }
  blocks.sort((a, b) => a[0]?.localeCompare(b[0] ?? '', 'ru') ?? 0);
  if (blocks.length === 0) {
    lines.push(`В ${monthTitle.toLocaleLowerCase('ru')} у сводки событий нет`);
    return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
  }
  for (const block of blocks) {
    lines.push(...block);
  }
  return packLines(lines, TELEGRAM_MESSAGE_LIMIT);
}

export function groupHello(): string {
  const digestTime = digestTimeMsk();
  return [
    `${boldText('Привет, девчата')}! Я ваша верная подружка на период армии 🤍`,
    '',
    `Я могу подсказать ${boldText('каждой')} из вас:`,
    `– срок службы (команда ${codeText('ддд')} или /mydmb);`,
    `– ближайшее событие (${codeText('ближайшее событие')} или /next_event, ${codeText('ближайшие события')} или /list_next_events);`,
    `– события на месяц (${codeText('календарь чата')} или /list_month_events, ${codeText('календарь')} или /month_events; можно добавить месяц, например ${codeText('календарь октябрь')})`,
    `– дембеля в чате (${codeText('Сводка')} или /list_dmb);`,
    `– действующие призывы (${codeText('список участников чата')} или /list_members);`,
    `– все пары сводки (${codeText('список всех участников чата')} или /list_all_members);`,
    `– события на сегодня (${codeText('События')} или /list_events), в том числе свои события пары`,
    '',
    `✍🏻 Сводку ддд присылаю в настраиваемый час по Москве (по умолчанию ${digestTime}). События и поздравления – не раньше часа событий, тоже по Москве. Календарный день в беседе по умолчанию московский – сменить ${codeText('Пояс +N')} в настройках`,
    '',
    `Админы: ${codeText('Настройки ⚙️')} или /lists_settings – настройки таймера беседы`,
    '',
    `В сводку: личка с датами, затем ${codeText('Новый таймер')} или /newdmb. Выйти: ${codeText('убрать меня')} или /out_dmb`,
    '',
    boldText('Я рада быть здесь!'),
  ].join('\n');
}

export function groupNeedPrivate(): string {
  return 'Сначала напиши мне в личку и укажи даты';
}

function digestNick(user: UserRecord): string {
  const plain = user.firstName.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  return plain || 'подруга';
}

export function groupJoinedDigest(user: UserRecord): string {
  return `Супер! ${digestNick(user)}, теперь ты появишься в сводке и я смогу тебя поздравить с армейскими событиями 🤍`;
}

export function groupAlreadyInDigest(): string {
  return 'Милая, ты уже зарегистрирована 🤍';
}

export function digestIntervalPhrase(mode: DigestMode, customDays: number): string {
  switch (mode) {
    case 'daily':
      return 'каждый день';
    case 'weekly':
      return 'раз в неделю, каждые 7 дней';
    case 'monthly':
      return 'раз в месяц, каждые 30 дней';
    case 'custom': {
      const days = Math.min(365, Math.max(1, Math.trunc(customDays) || 1));
      return `раз в ${formatDays(days)}`;
    }
    case 'never':
      return 'никогда';
  }
}

export function digestListJoinHint(): string {
  return 'Чтобы попасть в этот список, напиши мне в личку и укажи даты, а затем в этом чате пришли команду Новый таймер или /newdmb';
}

export function digestHolidayIntro(now: Date = new Date()): string {
  const date = escapeHtml(formatHumanDate(moscowCalendarToday(now)));
  return `Сегодня <u><b>${date}</b></u>, а я поздравляю с новой отметкой! 🤍`;
}

export function digestHolidayPersonLine(
  user: {
    telegramId: number;
    userName: string;
    partnerName: string;
    firstName: string;
  },
  title: string,
): string {
  return `${coupleLinkHtml(user)} празднуют ${boldText(title.toLocaleLowerCase('ru'))}`;
}

export function digestHolidayJoinHint(): string {
  return `<i>Чтобы получать поздравления, напиши команду ${codeText('Новый таймер')} или /newdmb</i>`;
}

export function groupDemobilizationCelebration(user: UserRecord): string {
  const pair = coupleHtml(user);
  const username = user.username?.replace(/^@/, '').trim();
  const closing = username
    ? `@${escapeHtml(username)}, счастливого <b>совместного</b> будущего!`
    : `${pair}, счастливого <b>совместного</b> будущего!`;
  return [
    '🎖️ <b>ДОЛГОЖДАННЫЙ ДЕМБЕЛЬ</b>',
    '',
    `Сегодня дембель у ${pair}`,
    '',
    closing,
  ].join('\n');
}

export function groupEnlistmentCelebration(user: UserRecord): string {
  const pair = coupleHtml(user);
  const verb = user.userName.trim() && user.partnerName.trim() ? 'отмечают' : 'отмечает';
  return [
    '💔 <b>ПРИЗЫВ</b>',
    '',
    `${pair} сегодня ${verb} призыв`,
    '',
    'Это не повод расстраиваться, ведь таймер наконец-то начал тикать!',
  ].join('\n');
}

export function digestDaysModeSaved(mode: DigestDaysMode): string {
  return mode === 'timer' ? 'Режим ддд: по таймеру' : 'Режим ддд: по календарю';
}

export function chatTimeZoneSaved(timeZone: string): string {
  const offset = mskOffsetFromTimeZone(timeZone);
  return `Часовой пояс беседы – ${timeZoneLabel(timeZone)} (${mskOffsetLabel(offset)})`;
}

export function settingsChangeSaved(line: string): string {
  return line;
}

function autoSettingStatusLine(
  label: string,
  on: boolean,
  when: string,
  clock: string,
  zone: string,
): string {
  if (!on) {
    return `${label}: нет ❌`;
  }
  return `${label}: ${when}, ${clock} ${zone} ✅`;
}

export function timerSettingsMessage(chat: ChatRecord): string {
  const digestOn = autoScheduleEnabled(chat.digestSchedule);
  const eventsOn = autoScheduleEnabled(chat.eventsSchedule);
  const dddLabel = chat.digestDaysMode === 'timer' ? 'по таймеру ⏳' : 'по календарю 📆';
  const zoneOffset = mskOffsetLabel(mskOffsetFromTimeZone(chat.timeZone));

  return [
    `⚙️ ${boldText('Настройки таймера')}`,
    '',
    autoSettingStatusLine(
      'Автосводка',
      digestOn,
      scheduleSummaryLine(chat.digestSchedule),
      formatClock(chat.digestHour, chat.digestMinute),
      zoneOffset,
    ),
    autoSettingStatusLine(
      'Автопоздравления',
      eventsOn,
      scheduleSummaryLine(chat.eventsSchedule),
      formatClock(chat.eventsHour, chat.eventsMinute),
      zoneOffset,
    ),
    `Режим отображения ддд: ${dddLabel}`,
    `Пояс: ${escapeHtml(timeZoneLabel(chat.timeZone))}`,
    '',
    '<i><b>КАК НАСТРОИТЬ АВТОСВОДКУ/АВТОПОЗДРАВЛЕНИЯ</b></i>',
    '',
    `${codeText('Частота сводки N')} / ${codeText('Частота поздравлений N')} (каждые N дней)`,
    `${codeText('Частота сводки понедельник')} / ${codeText('Частота поздравлений понедельник')} (каждый пн) и другие дни`,
    `${codeText('Частота сводки 8 число')} / ${codeText('Частота поздравлений 8 число')} (каждое 8 число месяца) и другие числа`,
    `${codeText('Частота сводки никогда')} / ${codeText('Частота поздравлений никогда')}`,
    '',
    `❗️ ${boldText('Важно:')} если установлена частота каждое 29-31 число месяца, а дней в месяце окажется меньше, сводка придет в последний день месяца.`,
    '',
    `Чтобы настроить время сводки, нужно вызвать команду ${codeText('Время сводки 10:00')} / ${codeText('Время поздравлений 10:00')} (любое время)`,
    '',
    `‼️ ${boldText('Более важно:')} частота и время сводки и поздравлений настраивается отдельно друг от друга.`,
    '',
    '<i><b>КАК НАСТРОИТЬ РЕЖИМ ОТОБРАЖЕНИЯ ДДД:</b></i>',
    '',
    `${codeText('Режим ддд по календарю')} или ${codeText('Режим ддд по таймеру')}`,
    '',
    `❗️ ${boldText('Чем они отличаются:')} режим по календарю показывает количество ддд, включая текущий день, а режим по таймеру показывает количество полных дней без текущего. Наглядно:`,
    '- если выбран режим по календарю, в день перед дембелем в сводке вы увидите 1 ддд,',
    '- если выбран режим по таймеру, в день перед дембелем в сводке вы увидите 0 ддд 🫶🏻',
    '',
    '<i><b>КАК НАСТРОИТЬ ЧАСОВОЙ ПОЯС</b></i>',
    '',
    `${codeText('Пояс 0')} (МСК) или ${codeText('Пояс +3')} (любой часовой пояс относительно МСК)`,
  ].join('\n');
}

export function groupLeftDigest(user: UserRecord): string {
  return `${digestNick(user)}, убрала тебя из сводки этого чата. Вернуться – Новый таймер или /newdmb`;
}

export function groupNotInDigest(): string {
  return 'Тебя нет в сводке этой беседы. Чтобы вернуться – Новый таймер или /newdmb';
}

export function groupNoNearestEvent(): string {
  return 'На срок службы ближайших событий не осталось';
}

export function digestAdminsOnly(): string {
  return `Настройки списков меняет ${boldText('только')} администратор беседы`;
}

export function digestAdminsOnlyAlert(): string {
  return 'Настройки списков меняет только администратор беседы';
}

export function groupFeatureOnly(): string {
  return 'Это команда для беседы. Здесь смотри срок через /mydmb.';
}

export function groupNeedDates(): string {
  return 'У тебя ещё нет дат службы. Напиши мне в личку, я запишу.';
}

export function groupTermForPerson(user: UserRecord, timeZone: string, now = new Date()): string {
  return termMessage(user, now, userLinkHtml(user), timeZone);
}

export function groupWeeksForPerson(user: UserRecord, timeZone: string, now = new Date()): string {
  return weeksMessage(user, now, userLinkHtml(user), timeZone);
}

export function groupMonthsForPerson(user: UserRecord, timeZone: string, now = new Date()): string {
  return monthsMessage(user, now, userLinkHtml(user), timeZone);
}

export function groupTimerOnlyInChat(): string {
  return 'Чужой срок и события смотри в беседе: «ддд», «ндд», «мдд» или «ближайшее событие» с @имя, либо ответь на сообщение этими словами';
}

export function groupTimerUnknown(): string {
  return 'Этого человека я не знаю. Пусть напишет мне в личку /start и поставит даты.';
}

export function groupTimerAmbiguous(): string {
  return 'По этому имени нашлось несколько человек. Ответь на сообщение нужного человека словом ддд, ндд, мдд или ближайшее событие';
}

export function groupTimerNotInDigest(): string {
  return 'Этого человека нет в сводке этой беседы.';
}

export function groupSlowDown(): string {
  return 'Секунду, я ещё собираю прошлый ответ в этом чате';
}

export function tooManyCustomEvents(): string {
  return 'Своих событий уже 100. Удали лишние, потом добавлю новое.';
}

export function duplicateCustomEvent(): string {
  return 'Такое событие на эту дату уже есть.';
}

export function groupTimerNotInChat(): string {
  return 'Этого человека нет в чате';
}

export function groupTimerMembershipUnknown(): string {
  return 'Не получилось проверить, состоит ли этот человек в беседе.';
}

export function groupTimerNoDates(): string {
  return 'Дат службы ещё нет. Пусть твоя подруга напишет мне в личку';
}

export function groupNeedSubscription(): string {
  return `Чтобы я могла отвечать, подпишись на канал «Девичья служба»: ${channelUrl}`;
}

const AUDIENCE_LIMIT = 3500;

function formatAudienceWhen(iso: string | null): string {
  if (!iso) {
    return 'неизвестно';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'неизвестно';
  }
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(date)
    .replace(',', '');
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function packPlain(text: string): string[] {
  if (text.length <= AUDIENCE_LIMIT) {
    return [text];
  }
  const messages: string[] = [];
  let current = '';
  for (const line of text.split('\n')) {
    const next = current ? `${current}\n${line}` : line;
    if (next.length > AUDIENCE_LIMIT && current) {
      messages.push(current);
      current = line;
      continue;
    }
    current = next;
  }
  if (current) {
    messages.push(current);
  }
  return messages;
}

export function audienceMessages(snapshot: AudienceSnapshot): string[] {
  const head = [
    `Пользователей ${snapshot.users}`,
    `С именем ${snapshot.withUsername}`,
    `Без имени ${snapshot.withoutUsername}`,
    `Групп, где бот есть, ${snapshot.groupsNow}`,
    `Групп, откуда бот вышел, ${snapshot.groupsLeft}`,
  ];
  const people = snapshot.people.map(
    (person) => `${person.telegramId} ${person.username ?? 'без имени'} с ${formatAudienceWhen(person.addedAt)}`,
  );
  const groupLine = (group: AudienceSnapshot['groups'][number]): string => {
    const title = oneLine(group.title) || 'без названия';
    const added = `добавлен ${formatAudienceWhen(group.addedAt)}`;
    if (group.present) {
      return `${group.chatId} ${title} ${added}`;
    }
    return `${group.chatId} ${title} ${added} удалён ${formatAudienceWhen(group.removedAt)}`;
  };
  const currentGroups = snapshot.groups.filter((group) => group.present).map(groupLine);
  const leftGroups = snapshot.groups.filter((group) => !group.present).map(groupLine);
  const blocks = [head.join('\n')];
  if (people.length > 0) {
    blocks.push(['Люди', ...people].join('\n'));
  }
  if (currentGroups.length > 0) {
    blocks.push(['Группы', ...currentGroups].join('\n'));
  }
  if (leftGroups.length > 0) {
    blocks.push(['Вышел', ...leftGroups].join('\n'));
  }
  return packPlain(blocks.join('\n\n'));
}
