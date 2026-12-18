import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { formatAhead, formatMeasure, type StripView } from '@/utils/serviceRituals';

import { RitualIcon } from '../components/rituals/RitualIcon';
import { useServicePicture } from '../hooks/useServicePicture';
import type { WebStorage } from '../storage/schema';

const MARKS = 20;

function statusLine(strip: StripView): string {
  if (strip.status === 'done') {
    return 'Лента кончилась. Он дома.';
  }
  if (strip.status === 'before-service') {
    return 'Лента ждёт дня призыва.';
  }
  if (strip.status === 'waiting') {
    return `Резать начнётся ${format(strip.startsAt, 'd MMMM', { locale: ru })}.`;
  }
  if (strip.nextPieceInMs == null) {
    return 'Лента уже короче.';
  }
  return `Следующий сантиметр через ${formatAhead(strip.nextPieceInMs)}.`;
}

export function CentimeterScreen({ storage }: { storage: WebStorage }) {
  const picture = useServicePicture(storage);
  if (!picture) {
    return null;
  }
  const strip = picture.centimeter;
  const cut = strip.size === 0 ? 0 : strip.done / strip.size;

  return (
    <div className="ritual-stack">
      <section className="card">
        <div className="ritual-row">
          <div className="ritual-grow">
            <p className="ritual-hero-value">{formatMeasure(strip.left)}</p>
            <p className="ritual-kicker">см осталось</p>
          </div>
          <span style={{ color: 'var(--text-accent)' }}>
            <RitualIcon name="content-cut" size={32} />
          </span>
        </div>
        <div className="ritual-marks" style={{ margin: '16px 0 10px' }}>
          {Array.from({ length: MARKS }, (_, index) => (
            <span
              key={index}
              className={`ritual-mark${index / MARKS < cut ? ' ritual-mark-on' : ''}`}
            />
          ))}
        </div>
        <div className="ritual-track" aria-hidden>
          <span style={{ width: `${Math.round(cut * 100)}%` }} />
        </div>
        <p className="ritual-body" style={{ marginTop: 12 }}>
          {statusLine(strip)}
        </p>
      </section>
      <div className="ritual-facts">
        <div className="card">
          <div className="ritual-title">{formatMeasure(strip.done)} см</div>
          <div className="ritual-kicker">отрезано</div>
        </div>
        <div className="card">
          <div className="ritual-title">{format(strip.startsAt, 'd MMM yyyy', { locale: ru })}</div>
          <div className="ritual-kicker">начало</div>
        </div>
      </div>
      <p className="ritual-note">
        Последние сто дней срока отмечают лентой. Каждый день она короче на сантиметр. Здесь лента
        укорачивается сама, от текущей минуты до дембеля.
        {strip.shortened
          ? ' Срок короче ста дней, поэтому лента равна всему сроку, а не ста сантиметрам.'
          : ''}
      </p>
    </div>
  );
}
