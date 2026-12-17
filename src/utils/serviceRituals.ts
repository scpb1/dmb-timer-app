import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  startOfDay,
} from 'date-fns';

import type { TimerPhase } from '@/types/timer';
import { formatCount } from '@/utils/inflection';
import { calendarMonthParts, resolveTimerPhase } from '@/utils/timer/time';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

export const CENTIMETER_DAYS = 100;
export const PACK_LEAVES = 30;

export const SERVICE_QUOTES = [
  'Каждый подъём — на шаг ближе к дому.',
  'Дембель не опаздывает. Он просто идёт своим шагом.',
  'День, который прожит, уже не нужно ждать.',
  'Письмо короче дня, но день держится на нём.',
  'Середина тише начала. Это не значит, что легче.',
  'Домой возвращаются не сразу. Сначала возвращается календарь.',
  'Срок кончается датой. Ожидание копится по суткам.',
  'Последние дни длинные не потому, что их много.',
  'Он там по распорядку. Ты здесь по своим часам. День один.',
  'Сто дней — это лента. Тридцать — пачка. Один — сегодня.',
  'Не считай только то, что осталось. Пройденное тоже твоё.',
  'Утро в части и утро дома сходятся в одной дате.',
  'Когда пачка тоньше, голос в трубке ближе.',
  'Свобода не приходит внезапно. Она складывается из суток.',
  'Отбой там не выключает твой день. Но приближает его конец.',
  'Лента висит на стене. Пачка лежит в руке. Обе кончаются домом.',
] as const;

export interface ServiceRank {
  id: string;
  minRatio: number;
  name: string;
  description: string;
  icon: string;
}

/** Имена из казарменной лестницы, тексты — про ожидание, не про шутки части. */
export const SERVICE_RANKS: ServiceRank[] = [
  {
    id: 'smell',
    minRatio: 0,
    name: 'Запах',
    description: 'Только уехал. Дни ещё пахнут домом.',
    icon: 'flower-outline',
  },
  {
    id: 'spirit',
    minRatio: 0.03,
    name: 'Дух',
    description: 'Первые недели позади. Служба уже не чужая.',
    icon: 'feather',
  },
  {
    id: 'elephant',
    minRatio: 0.25,
    name: 'Слон',
    description: 'Четверть срока. Письма и звонки сложились в ритм.',
    icon: 'shield-outline',
  },
  {
    id: 'ladle',
    minRatio: 0.5,
    name: 'Черпак',
    description: 'Середина. Отсюда срок идёт под гору.',
    icon: 'anchor',
  },
  {
    id: 'elder',
    minRatio: 0.75,
    name: 'Дед',
    description: 'Три четверти за спиной. Дом уже можно считать.',
    icon: 'star-outline',
  },
  {
    id: 'dmb',
    minRatio: 1,
    name: 'Дембель',
    description: 'Срок закрыт. Он дома.',
    icon: 'home',
  },
];

export interface RoutineStep {
  minutes: number;
  name: string;
  icon: string;
}

/** Его день, не твой. Короткий распорядок, без попытки угадать часть. */
export const SERVICE_ROUTINE: RoutineStep[] = [
  { minutes: 6 * 60, name: 'Подъём', icon: 'alarm' },
  { minutes: 6 * 60 + 10, name: 'Зарядка', icon: 'run' },
  { minutes: 6 * 60 + 40, name: 'Умывание', icon: 'water-outline' },
  { minutes: 7 * 60, name: 'Завтрак', icon: 'coffee-outline' },
  { minutes: 8 * 60, name: 'Развод', icon: 'flag-outline' },
  { minutes: 9 * 60, name: 'Занятия', icon: 'book-open-variant' },
  { minutes: 13 * 60 + 30, name: 'Обед', icon: 'silverware-fork-knife' },
  { minutes: 15 * 60, name: 'Работы', icon: 'wrench-outline' },
  { minutes: 18 * 60, name: 'Личное время', icon: 'cellphone' },
  { minutes: 19 * 60, name: 'Ужин', icon: 'food-outline' },
  { minutes: 21 * 60, name: 'Прогулка', icon: 'walk' },
  { minutes: 21 * 60 + 30, name: 'Поверка', icon: 'clipboard-text-outline' },
  { minutes: 22 * 60, name: 'Отбой', icon: 'weather-night' },
];

export interface MedalDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  at: (start: Date, end: Date) => Date;
}

function atRatio(start: Date, end: Date, ratio: number): Date {
  return new Date(start.getTime() + (end.getTime() - start.getTime()) * ratio);
}

function atOffset(start: Date, ms: number): Date {
  return new Date(start.getTime() + ms);
}

export const SERVICE_MEDALS: MedalDefinition[] = [
  {
    id: 'start',
    title: 'Первый день',
    description: 'Служба началась',
    icon: 'flag-outline',
    at: (start) => start,
  },
  {
    id: 'day',
    title: 'Первые сутки',
    description: 'Полные сутки в строю',
    icon: 'clock-outline',
    at: (start) => atOffset(start, DAY_MS),
  },
  {
    id: 'week',
    title: 'Первая неделя',
    description: 'Семь дней позади',
    icon: 'calendar',
    at: (start) => atOffset(start, 7 * DAY_MS),
  },
  {
    id: 'million-seconds',
    title: 'Миллион секунд',
    description: 'Миллион секунд службы',
    icon: 'flash',
    at: (start) => atOffset(start, 1_000_000 * 1000),
  },
  {
    id: 'hours-500',
    title: '500 часов',
    description: 'Пятьсот часов позади',
    icon: 'fire',
    at: (start) => atOffset(start, 500 * HOUR_MS),
  },
  {
    id: 'month',
    title: 'Первый месяц',
    description: 'Календарный месяц службы',
    icon: 'calendar-blank',
    at: (start) => addMonths(start, 1),
  },
  {
    id: 'hours-1000',
    title: '1000 часов',
    description: 'Тысяча часов срока',
    icon: 'timer-sand',
    at: (start) => atOffset(start, 1000 * HOUR_MS),
  },
  {
    id: 'p10',
    title: 'Десятая часть',
    description: 'Пройдено 10% срока',
    icon: 'chart-donut',
    at: (start, end) => atRatio(start, end, 0.1),
  },
  {
    id: 'p25',
    title: 'Четверть',
    description: 'Пройдена четверть срока',
    icon: 'medal-outline',
    at: (start, end) => atRatio(start, end, 0.25),
  },
  {
    id: 'days-100',
    title: '100 дней',
    description: 'Сто дней службы',
    icon: 'calendar-check',
    at: (start) => atOffset(start, 100 * DAY_MS),
  },
  {
    id: 'ten-million-seconds',
    title: '10 миллионов секунд',
    description: 'Десять миллионов секунд в строю',
    icon: 'rocket',
    at: (start) => atOffset(start, 10_000_000 * 1000),
  },
  {
    id: 'equator',
    title: 'Экватор',
    description: 'Ровно половина. Дальше — под гору',
    icon: 'scale-balance',
    at: (start, end) => atRatio(start, end, 0.5),
  },
  {
    id: 'hours-5000',
    title: '5000 часов',
    description: 'Пять тысяч часов срока',
    icon: 'weight',
    at: (start) => atOffset(start, 5000 * HOUR_MS),
  },
  {
    id: 'p75',
    title: 'Три четверти',
    description: 'Пройдено 75% срока',
    icon: 'star-half-full',
    at: (start, end) => atRatio(start, end, 0.75),
  },
  {
    id: 'left-100',
    title: 'Сто дней до дома',
    description: 'Пора доставать сантиметр',
    icon: 'content-cut',
    at: (_start, end) => new Date(end.getTime() - 100 * DAY_MS),
  },
  {
    id: 'p90',
    title: 'Девяносто процентов',
    description: 'Финишная прямая',
    icon: 'star-outline',
    at: (start, end) => atRatio(start, end, 0.9),
  },
  {
    id: 'left-30',
    title: 'Пачка',
    description: 'Последний месяц. Пора собирать листки',
    icon: 'layers-outline',
    at: (_start, end) => new Date(end.getTime() - 30 * DAY_MS),
  },
  {
    id: 'left-7',
    title: 'Неделя до дома',
    description: 'Семь суток до дембеля',
    icon: 'briefcase-outline',
    at: (_start, end) => new Date(end.getTime() - 7 * DAY_MS),
  },
  {
    id: 'left-1',
    title: 'Последние сутки',
    description: 'Завтра он дома',
    icon: 'weather-sunset',
    at: (_start, end) => new Date(end.getTime() - DAY_MS),
  },
  {
    id: 'last-hour',
    title: 'Последний час',
    description: 'Час до конца срока',
    icon: 'timer-outline',
    at: (_start, end) => new Date(end.getTime() - HOUR_MS),
  },
  {
    id: 'demob',
    title: 'Дембель',
    description: 'Срок закрыт',
    icon: 'trophy-outline',
    at: (_start, end) => end,
  },
];

const PERCENT_MARKS: { ratio: number; label: string }[] = [
  { ratio: 0.1, label: '10%' },
  { ratio: 0.25, label: '25%' },
  { ratio: 1 / 3, label: '33,3%' },
  { ratio: 0.5, label: '50%' },
  { ratio: 2 / 3, label: '66,7%' },
  { ratio: 0.75, label: '75%' },
  { ratio: 0.9, label: '90%' },
  { ratio: 0.99, label: '99%' },
];

export interface RankView {
  /** null, пока служба не началась */
  name: string;
  description: string;
  icon: string;
  nextName: string | null;
  /** 0..1 внутри текущего звания */
  segment: number;
  nextAt: Date | null;
  waiting: boolean;
}

export interface TodayView {
  phase: TimerPhase;
  dayNumber: number;
  totalDays: number;
  dayRatio: number;
  daysUntilStart: number;
}

export interface RoutineView {
  currentName: string;
  currentIcon: string;
  nextName: string;
  nextIcon: string;
  nextAt: Date;
  sleeping: boolean;
}

export type StripStatus = 'before-service' | 'waiting' | 'active' | 'done';

export interface StripView {
  status: StripStatus;
  /** Длина ленты или толщина пачки. У короткого срока меньше ста и тридцати. */
  size: number;
  left: number;
  done: number;
  startsAt: Date;
  /** Сколько ждать следующего деления, пока ритуал идёт. */
  nextPieceInMs: number | null;
  /** Весь срок короче полного ритуала. */
  shortened: boolean;
}

export interface MedalView {
  id: string;
  title: string;
  description: string;
  icon: string;
  at: Date;
  earned: boolean;
}

export interface UnitRow {
  label: string;
  passed: number;
  left: number;
}

export interface FunStat {
  icon: string;
  label: string;
  value: number;
}

export interface MilestoneView {
  label: string;
  at: Date;
  reached: boolean;
  isNext: boolean;
}

export interface ServicePicture {
  phase: TimerPhase;
  ratio: number;
  start: Date;
  end: Date;
  now: Date;
  totalDays: number;
  daysLeft: number;
  rank: RankView;
  today: TodayView;
  routine: RoutineView;
  centimeter: StripView;
  pack: StripView;
  medals: MedalView[];
  earnedMedalCount: number;
  nextMedal: MedalView | null;
  units: UnitRow[];
  fun: FunStat[];
  milestones: MilestoneView[];
  quoteIndex: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function quoteIndexForDay(now: Date): number {
  const day = Math.floor(startOfDay(now).getTime() / DAY_MS);
  return ((day % SERVICE_QUOTES.length) + SERVICE_QUOTES.length) % SERVICE_QUOTES.length;
}

export function formatAhead(ms: number): string {
  if (ms <= 0) {
    return 'сейчас';
  }
  const totalMinutes = Math.max(1, Math.round(ms / MINUTE_MS));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return hours > 0
      ? `${formatCount(days, 'day')} ${formatCount(hours, 'hour')}`
      : formatCount(days, 'day');
  }
  if (hours > 0) {
    return minutes > 0
      ? `${formatCount(hours, 'hour')} ${formatCount(minutes, 'minute')}`
      : formatCount(hours, 'hour');
  }
  return formatCount(minutes, 'minute');
}

export function formatWhole(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(value));
}

export function formatMeasure(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function rankView(ratio: number, phase: TimerPhase, start: Date, end: Date): RankView {
  if (phase === 'before') {
    return {
      name: 'Ещё не началось',
      description: 'Звание появится в день призыва.',
      icon: 'clock-outline',
      nextName: SERVICE_RANKS[0]?.name ?? null,
      segment: 0,
      nextAt: start,
      waiting: true,
    };
  }

  let index = 0;
  SERVICE_RANKS.forEach((rank, itemIndex) => {
    if (ratio + 1e-9 >= rank.minRatio) {
      index = itemIndex;
    }
  });
  const current = SERVICE_RANKS[index] ?? SERVICE_RANKS[0];
  const next = SERVICE_RANKS[index + 1];
  const span = end.getTime() - start.getTime();
  const segment = next
    ? clamp01((ratio - current.minRatio) / (next.minRatio - current.minRatio))
    : 1;
  return {
    name: current.name,
    description: current.description,
    icon: current.icon,
    nextName: next?.name ?? null,
    segment,
    nextAt: next ? new Date(start.getTime() + span * next.minRatio) : null,
    waiting: false,
  };
}

function routineView(now: Date): RoutineView {
  const minutes = now.getHours() * 60 + now.getMinutes();
  let index = SERVICE_ROUTINE.length - 1;
  SERVICE_ROUTINE.forEach((step, stepIndex) => {
    if (step.minutes <= minutes) {
      index = stepIndex;
    }
  });
  const current = SERVICE_ROUTINE[index] ?? SERVICE_ROUTINE[0];
  const next = SERVICE_ROUTINE[(index + 1) % SERVICE_ROUTINE.length] ?? current;
  const nextAt = new Date(now);
  nextAt.setHours(Math.floor(next.minutes / 60), next.minutes % 60, 0, 0);
  if (nextAt.getTime() <= now.getTime()) {
    nextAt.setDate(nextAt.getDate() + 1);
  }
  const sleeping = minutes >= 22 * 60 || minutes < 6 * 60;
  return {
    currentName: sleeping ? 'Сон' : current.name,
    currentIcon: sleeping ? 'weather-night' : current.icon,
    nextName: next.name,
    nextIcon: next.icon,
    nextAt,
    sleeping,
  };
}

function stripView(
  fullSize: number,
  start: Date,
  end: Date,
  now: Date,
  phase: TimerPhase,
): StripView {
  const totalDays = Math.max(0, differenceInCalendarDays(end, start));
  const size = Math.max(1, Math.min(fullSize, totalDays || fullSize));
  const startsAt = new Date(end.getTime() - size * DAY_MS);
  const shortened = totalDays > 0 && totalDays < fullSize;

  if (phase === 'after' || now.getTime() >= end.getTime()) {
    return {
      status: 'done',
      size,
      left: 0,
      done: size,
      startsAt,
      nextPieceInMs: null,
      shortened,
    };
  }

  if (phase === 'before' || now.getTime() < startsAt.getTime()) {
    return {
      status: phase === 'before' ? 'before-service' : 'waiting',
      size,
      left: size,
      done: 0,
      startsAt,
      nextPieceInMs: null,
      shortened,
    };
  }

  const left = Math.min(size, Math.max(0, (end.getTime() - now.getTime()) / DAY_MS));
  const fractional = left - Math.floor(left);
  return {
    status: 'active',
    size,
    left,
    done: size - left,
    startsAt,
    nextPieceInMs: (fractional > 0 ? fractional : 1) * DAY_MS,
    shortened,
  };
}

export function listMedals(start: Date, end: Date, now: Date): MedalView[] {
  return SERVICE_MEDALS.map((medal) => {
    const at = medal.at(start, end);
    return {
      id: medal.id,
      title: medal.title,
      description: medal.description,
      icon: medal.icon,
      at,
      earned: at.getTime() <= now.getTime(),
    };
  })
    .filter((medal) => medal.at.getTime() >= start.getTime() && medal.at.getTime() <= end.getTime())
    .sort((left, right) => left.at.getTime() - right.at.getTime());
}

function countClockHits(from: Date, to: Date, hour: number, minute = 0): number {
  if (to.getTime() <= from.getTime()) {
    return 0;
  }
  const first = new Date(from);
  first.setHours(hour, minute, 0, 0);
  if (first.getTime() < from.getTime()) {
    first.setDate(first.getDate() + 1);
  }
  if (first.getTime() >= to.getTime()) {
    return 0;
  }
  return Math.floor((to.getTime() - first.getTime()) / DAY_MS) + 1;
}

function countWeekdays(from: Date, to: Date, weekday: number): number {
  const endDay = startOfDay(to);
  let cursor = startOfDay(from);
  let count = 0;
  while (cursor.getTime() < endDay.getTime()) {
    if (cursor.getDay() === weekday) {
      count += 1;
    }
    cursor = addDays(cursor, 1);
  }
  return count;
}

function funStats(from: Date, to: Date): FunStat[] {
  const leftMs = Math.max(0, to.getTime() - from.getTime());
  return [
    { icon: 'coffee-outline', label: 'Завтраков', value: countClockHits(from, to, 7) },
    { icon: 'silverware-fork-knife', label: 'Обедов', value: countClockHits(from, to, 13, 30) },
    { icon: 'food-outline', label: 'Ужинов', value: countClockHits(from, to, 19) },
    { icon: 'alarm', label: 'Подъёмов', value: countClockHits(from, to, 6) },
    { icon: 'weather-night', label: 'Отбоев', value: countClockHits(from, to, 22) },
    { icon: 'broom', label: 'Суббот', value: countWeekdays(from, to, 6) },
    { icon: 'white-balance-sunny', label: 'Воскресений', value: countWeekdays(from, to, 0) },
    { icon: 'calendar-today', label: 'Понедельников', value: countWeekdays(from, to, 1) },
    { icon: 'heart-outline', label: 'Ударов сердца', value: Math.round((leftMs / MINUTE_MS) * 72) },
  ];
}

function unitRows(start: Date, end: Date, now: Date, phase: TimerPhase): UnitRow[] {
  const passedUntil = phase === 'before' ? start : now.getTime() < end.getTime() ? now : end;
  const leftFrom = phase === 'after' ? end : now.getTime() > start.getTime() ? now : start;
  const passedMs = phase === 'before' ? 0 : Math.max(0, passedUntil.getTime() - start.getTime());
  const leftMs = phase === 'after' ? 0 : Math.max(0, end.getTime() - leftFrom.getTime());
  const passedMonths =
    phase === 'before' ? { months: 0, days: 0 } : calendarMonthParts(start, passedUntil);
  const leftMonths = phase === 'after' ? { months: 0, days: 0 } : calendarMonthParts(leftFrom, end);

  const row = (label: string, passed: number, left: number): UnitRow => ({
    label,
    passed,
    left,
  });

  return [
    row('Месяцев', passedMonths.months, leftMonths.months),
    row('Недель', passedMs / (7 * DAY_MS), leftMs / (7 * DAY_MS)),
    row('Дней', passedMs / DAY_MS, leftMs / DAY_MS),
    row('Часов', passedMs / HOUR_MS, leftMs / HOUR_MS),
    row('Минут', passedMs / MINUTE_MS, leftMs / MINUTE_MS),
    row('Секунд', passedMs / 1000, leftMs / 1000),
  ];
}

function milestones(start: Date, end: Date, now: Date): MilestoneView[] {
  const span = end.getTime() - start.getTime();
  const marks = PERCENT_MARKS.map((mark) => ({
    label: mark.label,
    at: new Date(start.getTime() + span * mark.ratio),
    reached: start.getTime() + span * mark.ratio <= now.getTime(),
    isNext: false,
  }));
  const nextIndex = marks.findIndex((mark) => !mark.reached);
  if (nextIndex >= 0 && marks[nextIndex]) {
    marks[nextIndex].isNext = true;
  }
  return marks;
}

/** Снимок срока для экранов ритуалов и листа «Служба». Даты — полуночи, как у таймера. */
export function buildServicePicture(enlistment: Date, demobilization: Date, now: Date): ServicePicture {
  const start = startOfDay(enlistment);
  const end = startOfDay(demobilization);
  const phase = resolveTimerPhase(enlistment, demobilization, now);
  const span = Math.max(0, end.getTime() - start.getTime());
  const ratio =
    phase === 'before' ? 0 : phase === 'after' || span === 0 ? 1 : clamp01((now.getTime() - start.getTime()) / span);
  const totalDays = Math.max(0, differenceInCalendarDays(end, start));
  const today = startOfDay(now);
  const daysLeft =
    phase === 'after' ? 0 : Math.max(0, differenceInCalendarDays(end, phase === 'before' ? start : today));
  const medals = listMedals(start, end, now);
  const earned = medals.filter((medal) => medal.earned);
  const funFrom = phase === 'after' ? end : now.getTime() > start.getTime() ? now : start;
  const funTo = end;

  return {
    phase,
    ratio,
    start,
    end,
    now,
    totalDays,
    daysLeft,
    rank: rankView(ratio, phase, start, end),
    today: {
      phase,
      dayNumber:
        phase === 'before'
          ? 0
          : phase === 'after'
            ? totalDays
            : Math.min(totalDays, differenceInCalendarDays(today, start) + 1),
      totalDays,
      dayRatio: clamp01((now.getTime() - today.getTime()) / DAY_MS),
      daysUntilStart: phase === 'before' ? Math.max(0, differenceInCalendarDays(start, today)) : 0,
    },
    routine: routineView(now),
    centimeter: stripView(CENTIMETER_DAYS, start, end, now, phase),
    pack: stripView(PACK_LEAVES, start, end, now, phase),
    medals,
    earnedMedalCount: earned.length,
    nextMedal: medals.find((medal) => !medal.earned) ?? null,
    units: unitRows(start, end, now, phase),
    fun: phase === 'after' ? [] : funStats(funFrom, funTo),
    milestones: milestones(start, end, now),
    quoteIndex: quoteIndexForDay(now),
  };
}

export interface MedalSighting {
  seen: number;
  persist: boolean;
  freshTitles: string[];
}

/** Первый запуск запоминает уже полученные медали без праздника. */
export function nextMedalSighting(seenRaw: string | null, medals: Pick<MedalView, 'earned' | 'title'>[]): MedalSighting {
  const earned = medals.filter((medal) => medal.earned);
  const count = earned.length;
  if (seenRaw == null || seenRaw.trim() === '') {
    return { seen: count, persist: true, freshTitles: [] };
  }
  const parsed = Number(seenRaw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return { seen: count, persist: true, freshTitles: [] };
  }
  if (count > parsed) {
    return {
      seen: count,
      persist: true,
      freshTitles: earned.slice(parsed).map((medal) => medal.title),
    };
  }
  if (count < parsed) {
    return { seen: count, persist: true, freshTitles: [] };
  }
  return { seen: count, persist: false, freshTitles: [] };
}
