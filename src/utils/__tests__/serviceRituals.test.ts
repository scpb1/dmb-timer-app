import { addDays } from 'date-fns';

import { medalFireAt, medalNotificationRequests } from '@/utils/medalNotifications';
import {
  buildServicePicture,
  CENTIMETER_DAYS,
  formatAhead,
  nextMedalSighting,
  PACK_LEAVES,
  quoteIndexForDay,
} from '@/utils/serviceRituals';

const start = new Date(2026, 0, 1);
const end = new Date(2027, 0, 1);

describe('serviceRituals', () => {
  it('до призыва звания ещё нет, лента и пачка ждут', () => {
    const picture = buildServicePicture(start, end, new Date(2025, 11, 20, 12));

    expect(picture.phase).toBe('before');
    expect(picture.rank.waiting).toBe(true);
    expect(picture.centimeter.status).toBe('before-service');
    expect(picture.pack.status).toBe('before-service');
    expect(picture.earnedMedalCount).toBe(0);
  });

  it('на середине срока звание Черпак, сантиметр ещё не режут', () => {
    const picture = buildServicePicture(start, end, new Date(2026, 6, 3, 12));

    expect(picture.rank.name).toBe('Черпак');
    expect(picture.rank.id).toBe('ladle');
    expect(picture.rank.ladder.map((step) => step.id)).toEqual([
      'smell',
      'spirit',
      'elephant',
      'ladle',
      'elder',
      'dmb',
    ]);
    expect(picture.rank.ladder.find((step) => step.isCurrent)?.name).toBe('Черпак');
    expect(picture.centimeter.status).toBe('waiting');
    expect(picture.centimeter.size).toBe(CENTIMETER_DAYS);
    expect(picture.pack.status).toBe('waiting');
  });

  it('в последние дни режется лента и снимается пачка', () => {
    const picture = buildServicePicture(start, end, new Date(2026, 11, 20, 12));

    expect(picture.centimeter.status).toBe('active');
    expect(picture.centimeter.left).toBeGreaterThan(10);
    expect(picture.centimeter.left).toBeLessThan(13);
    expect(picture.pack.status).toBe('active');
    expect(picture.pack.size).toBe(PACK_LEAVES);
    expect(picture.pack.left).toBeGreaterThan(10);
    expect(picture.pack.left).toBeLessThan(13);
  });

  it('после дембеля лента и пачка пустые, звание Дембель', () => {
    const picture = buildServicePicture(start, end, new Date(2027, 0, 2, 9));

    expect(picture.phase).toBe('after');
    expect(picture.rank.name).toBe('Дембель');
    expect(picture.centimeter.status).toBe('done');
    expect(picture.centimeter.left).toBe(0);
    expect(picture.pack.status).toBe('done');
    expect(picture.fun).toHaveLength(0);
    expect(picture.medals.at(-1)?.id).toBe('demob');
    expect(picture.medals.at(-1)?.earned).toBe(true);
  });

  it('короткий срок укорачивает ленту и пачку и выбрасывает дальние медали', () => {
    const shortEnd = addDays(start, 20);
    const picture = buildServicePicture(start, shortEnd, addDays(start, 2));

    expect(picture.centimeter.shortened).toBe(true);
    expect(picture.centimeter.size).toBe(20);
    expect(picture.pack.shortened).toBe(true);
    expect(picture.pack.size).toBe(20);
    expect(picture.medals.some((medal) => medal.id === 'left-100')).toBe(false);
    expect(picture.medals.some((medal) => medal.id === 'hours-5000')).toBe(false);
    expect(picture.medals.some((medal) => medal.id === 'start')).toBe(true);
  });

  it('первый запуск не празднует старые медали, новая — празднует', () => {
    const medals = [
      { earned: true, title: 'Первый день' },
      { earned: true, title: 'Первые сутки' },
      { earned: false, title: 'Первая неделя' },
    ];

    expect(nextMedalSighting(null, medals)).toEqual({
      seen: 2,
      persist: true,
      freshTitles: [],
    });
    expect(nextMedalSighting('1', medals).freshTitles).toEqual(['Первые сутки']);
    expect(nextMedalSighting('2', medals).persist).toBe(false);
    expect(nextMedalSighting('5', medals)).toMatchObject({ seen: 2, freshTitles: [] });
  });

  it('цитата дня стабильна внутри суток', () => {
    const morning = new Date(2026, 3, 4, 1);
    const evening = new Date(2026, 3, 4, 23);
    expect(quoteIndexForDay(morning)).toBe(quoteIndexForDay(evening));
  });

  it('срок «через» собирается словами', () => {
    expect(formatAhead(2 * 86_400_000 + 3 * 3_600_000)).toBe('2 дня 3 часа');
    expect(formatAhead(0)).toBe('сейчас');
  });
});

describe('medalNotifications', () => {
  it('последний час ставится в точный момент, обычная медаль — на 9 утра', () => {
    const at = new Date(2026, 5, 10, 15, 30);
    const now = new Date(2026, 5, 10, 8);

    expect(medalFireAt('p10', at, now)?.getHours()).toBe(9);
    expect(medalFireAt('last-hour', at, now)?.getTime()).toBe(at.getTime());
    expect(medalFireAt('p10', at, new Date(2026, 5, 10, 16))).toBeNull();
  });

  it('в расписание попадают только будущие медали и не больше лимита', () => {
    const requests = medalNotificationRequests(start, end, new Date(2026, 0, 1, 8));

    expect(requests.length).toBeGreaterThan(0);
    expect(requests.length).toBeLessThanOrEqual(12);
    expect(requests.every((request) => request.trigger.date.getTime() > new Date(2026, 0, 1, 8).getTime())).toBe(
      true,
    );
    expect(requests[0]?.identifier.startsWith('medal:')).toBe(true);
  });
});
