import { inflectMonths } from './progress';

export type CatalogKind = 'dpp' | 'ddd' | 'month' | 'demobMonth' | 'equator' | 'ask' | 'share';

export interface CatalogEvent {
  id: string;
  name: string;
  kind: CatalogKind;
  days?: number;
  months?: number;
  /** Доля срока от 0 до 1. День считается от длины этой пары, не от 365. */
  share?: number;
  /** Стоит в списке событий сразу, пока человек его не удалит. */
  onByDefault?: boolean;
  aliases?: string[];
}

export const OATH_EVENT_ID = 'k07';
export const GRADUATION_EVENT_ID = 'k88';

/** Старые id, которые схлопнули в одну запись каталога. */
export const CATALOG_ID_ALIASES: Record<string, string> = {
  k79: 'k21',
  k82: 'k33',
  k85: 'k50',
};

const MONTH_IDS: Record<number, string> = {
  1: 'k06',
  2: 'k14',
  3: 'k20',
  4: 'k27',
  5: 'k34',
  6: 'k36',
  7: 'k38',
  8: 'k43',
  9: 'k51',
  10: 'k57',
  11: 'k64',
};

const DPP_HUNDRED_IDS: Record<number, string> = {
  100: 'k23',
  200: 'k37',
  300: 'k56',
};

const DDD_HUNDRED_IDS: Record<number, string> = {
  100: 'k48',
  200: 'k32',
  300: 'k15',
};

const MAX_MONTH_EVENTS = 30;
const HUNDRED_STEP = 100;
const MAX_HUNDRED_DAYS = 700;

function monthServiceName(count: number): string {
  return `${count} ${inflectMonths(count)} службы`;
}

function monthEvents(): CatalogEvent[] {
  const events: CatalogEvent[] = [];
  for (let months = 1; months <= MAX_MONTH_EVENTS; months += 1) {
    events.push({
      id: MONTH_IDS[months] ?? `month-${months}`,
      name: monthServiceName(months),
      kind: 'month',
      months,
      onByDefault: true,
    });
  }
  return events;
}

function hundredEvents(): CatalogEvent[] {
  const events: CatalogEvent[] = [];
  for (let days = HUNDRED_STEP; days <= MAX_HUNDRED_DAYS; days += HUNDRED_STEP) {
    events.push({
      id: DPP_HUNDRED_IDS[days] ?? `dpp-${days}`,
      name: `${days} дней после призыва`,
      kind: 'dpp',
      days,
      onByDefault: true,
      aliases: [`${days} дпп`],
    });
    events.push({
      id: DDD_HUNDRED_IDS[days] ?? `ddd-${days}`,
      name: `${days} дней до дембеля`,
      kind: 'ddd',
      days,
      onByDefault: true,
      aliases: [`${days} ддд`],
    });
  }
  return events;
}

const NAMED_EVENTS: CatalogEvent[] = [
  { id: 'k01', name: 'Призыв', kind: 'dpp', days: 0, onByDefault: true },
  { id: 'k02', name: 'Малая кочерга', kind: 'dpp', days: 7 },
  { id: 'k03', name: 'Малые барабанные палочки / Первые зеркала', kind: 'dpp', days: 11 },
  { id: 'k04', name: '350 дней до дембеля', kind: 'ddd', days: 350 },
  { id: 'k77', name: '5%', kind: 'share', share: 0.05 },
  { id: 'k05', name: 'Вторые зеркала', kind: 'dpp', days: 22 },
  { id: 'k08', name: 'Малые кудряшки / Третьи зеркала', kind: 'dpp', days: 33 },
  { id: 'k09', name: '10%', kind: 'share', share: 0.1 },
  { id: 'k10', name: 'Малые попугайчики', kind: 'dpp', days: 38 },
  { id: 'k11', name: 'Маленькие стульчики / Четвертые зеркала', kind: 'dpp', days: 44 },
  { id: 'k12', name: '50 дней службы', kind: 'dpp', days: 50 },
  { id: 'k78', name: '15%', kind: 'share', share: 0.15 },
  { id: 'k13', name: 'Пятые зеркала', kind: 'dpp', days: 55 },
  { id: 'k16', name: 'Шестые зеркала', kind: 'dpp', days: 66 },
  { id: 'k17', name: '20%', kind: 'share', share: 0.2 },
  { id: 'k18', name: 'Малые топорики / Седьмые зеркала', kind: 'dpp', days: 77 },
  { id: 'k19', name: 'Малые матрешки / Восьмые зеркала', kind: 'dpp', days: 88 },
  { id: 'k21', name: 'Прошла 1/4 службы', kind: 'share', share: 0.25, onByDefault: true, aliases: ['25%'] },
  { id: 'k22', name: 'Девятые зеркала', kind: 'dpp', days: 99 },
  { id: 'k24', name: '30%', kind: 'share', share: 0.3 },
  { id: 'k25', name: 'Малый заборчик', kind: 'dpp', days: 111 },
  { id: 'k26', name: '250 дней до дембеля', kind: 'ddd', days: 250 },
  { id: 'k28', name: 'Прошла 1/3 службы', kind: 'share', share: 1 / 3, onByDefault: true },
  { id: 'k80', name: '35%', kind: 'share', share: 0.35 },
  { id: 'k29', name: 'Малые гуси-лебеди', kind: 'ddd', days: 222 },
  { id: 'k30', name: 'Маленькая розетка', kind: 'ddd', days: 220 },
  { id: 'k31', name: '40%', kind: 'share', share: 0.4 },
  { id: 'k81', name: '45%', kind: 'share', share: 0.45 },
  { id: 'k33', name: 'Экватор', kind: 'equator', onByDefault: true, aliases: ['50%'] },
  { id: 'k83', name: '55%', kind: 'share', share: 0.55 },
  { id: 'k39', name: '150 дней до дембеля', kind: 'ddd', days: 150 },
  { id: 'k40', name: '60%', kind: 'share', share: 0.6 },
  { id: 'k41', name: 'Большая розетка', kind: 'dpp', days: 220 },
  { id: 'k42', name: 'Большие гуси-лебеди', kind: 'dpp', days: 222 },
  { id: 'k84', name: '65%', kind: 'share', share: 0.65 },
  { id: 'k44', name: 'Прошло 2/3 службы', kind: 'share', share: 2 / 3, onByDefault: true, aliases: ['Осталась 1/3 службы'] },
  { id: 'k45', name: '250 дней после призыва', kind: 'dpp', days: 250 },
  { id: 'k46', name: 'Большой заборчик', kind: 'ddd', days: 111 },
  { id: 'k47', name: '70%', kind: 'share', share: 0.7 },
  { id: 'k49', name: 'Десятые зеркала', kind: 'ddd', days: 99 },
  { id: 'k50', name: 'Прошло 3/4 службы', kind: 'share', share: 0.75, onByDefault: true, aliases: ['75%', 'Осталась 1/4 службы'] },
  { id: 'k52', name: 'Большие матрешки / Одиннадцатые зеркала', kind: 'ddd', days: 88 },
  { id: 'k53', name: 'Большие топорики / Двенадцатые зеркала', kind: 'ddd', days: 77 },
  { id: 'k54', name: '80%', kind: 'share', share: 0.8 },
  { id: 'k55', name: 'Тринадцатые зеркала', kind: 'ddd', days: 66 },
  { id: 'k86', name: '85%', kind: 'share', share: 0.85 },
  { id: 'k58', name: 'Ставьте водку в холодильник, вам до дембеля полтинник', kind: 'ddd', days: 50 },
  { id: 'k59', name: 'Большие стульчики / Четырнадцатые зеркала', kind: 'ddd', days: 44 },
  { id: 'k60', name: 'Ставим водку на паркет, нам до дома сорокет', kind: 'ddd', days: 40 },
  { id: 'k61', name: 'Большие попугайчики', kind: 'ddd', days: 38 },
  { id: 'k62', name: '90%', kind: 'share', share: 0.9 },
  { id: 'k63', name: 'Большие кудряшки / Пятнадцатые зеркала', kind: 'ddd', days: 33 },
  { id: 'k65', name: 'Дембельский месяц', kind: 'demobMonth' },
  { id: 'k66', name: 'Ставим водку у дверей, нам до дома тридцать дней', kind: 'ddd', days: 30 },
  { id: 'k67', name: 'Начинаем наливать, нам до дома двадцать пять', kind: 'ddd', days: 25 },
  { id: 'k68', name: 'Шестнадцатые зеркала', kind: 'ddd', days: 22 },
  { id: 'k69', name: 'Армейская пачка', kind: 'ddd', days: 20 },
  { id: 'k87', name: '95%', kind: 'share', share: 0.95 },
  { id: 'k70', name: '350 дней службы', kind: 'dpp', days: 350 },
  { id: 'k71', name: 'Большие барабанные палочки / Семнадцатые зеркала', kind: 'ddd', days: 11 },
  { id: 'k72', name: 'Космос', kind: 'ddd', days: 10 },
  { id: 'k73', name: 'Светофор красный', kind: 'ddd', days: 3, onByDefault: true },
  { id: 'k74', name: 'Светофор жёлтый', kind: 'ddd', days: 2, onByDefault: true, aliases: ['Светофор желтый'] },
  { id: 'k75', name: 'Светофор зелёный', kind: 'ddd', days: 1, onByDefault: true },
  { id: 'k76', name: 'Дембель', kind: 'ddd', days: 0, onByDefault: true, aliases: ['ДЕМБЕЛЬ'] },
];

const ASK_EVENTS: CatalogEvent[] = [
  { id: OATH_EVENT_ID, name: 'Присяга', kind: 'ask' },
  { id: GRADUATION_EVENT_ID, name: 'Выпускной', kind: 'ask' },
];

export const KNOWN_EVENTS: CatalogEvent[] = [...NAMED_EVENTS, ...monthEvents(), ...hundredEvents(), ...ASK_EVENTS];
