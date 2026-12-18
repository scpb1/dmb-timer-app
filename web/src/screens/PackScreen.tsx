import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { formatAhead, formatMeasure, type StripView } from '@/utils/serviceRituals';

import { RitualIcon } from '../components/rituals/RitualIcon';
import { useServicePicture } from '../hooks/useServicePicture';
import type { WebStorage } from '../storage/schema';

function statusLine(strip: StripView): string {
  if (strip.status === 'done') {
    return 'Пачка пустая. Он дома.';
  }
  if (strip.status === 'before-service') {
    return 'Пачку соберёте, когда служба начнётся.';
  }
  if (strip.status === 'waiting') {
    return `Собирать с ${format(strip.startsAt, 'd MMMM', { locale: ru })}.`;
  }
  if (strip.nextPieceInMs == null) {
    return 'Верхний листок уже тонкий.';
  }
  return `Следующий листок через ${formatAhead(strip.nextPieceInMs)}.`;
}

export function PackScreen({ storage }: { storage: WebStorage }) {
  const picture = useServicePicture(storage);
  if (!picture) {
    return null;
  }
  const strip = picture.pack;
  const leaves =
    strip.status === 'done'
      ? 0
      : strip.status === 'active'
        ? Math.max(1, Math.ceil(strip.left))
        : strip.size;

  return (
    <div className="ritual-stack">
      <section className="card">
        <div className="ritual-row">
          <div>
            <p className="ritual-hero-value">{formatMeasure(strip.left)}</p>
            <p className="ritual-kicker">листков в пачке</p>
          </div>
          <span style={{ color: 'var(--text-accent)' }}>
            <RitualIcon name="layers-outline" size={32} />
          </span>
        </div>
        {leaves > 0 ? (
          <div className="ritual-pack">
            {Array.from({ length: leaves }, (_, index) => {
              const fraction = strip.left % 1;
              const partial = strip.status === 'active' && index === 0 && fraction > 0.02;
              const width = partial ? Math.max(12, Math.round(fraction * 100)) : 100;
              return (
                <span
                  key={index}
                  className="ritual-leaf"
                  style={{
                    width: `${width}%`,
                    background:
                      strip.status === 'active' ? 'var(--text-accent)' : 'var(--overlay-muted)',
                  }}
                />
              );
            })}
          </div>
        ) : null}
        <p className="ritual-body" style={{ marginTop: 14 }}>
          {statusLine(strip)}
        </p>
      </section>
      <p className="ritual-note">
        Пачка — последний месяц, собранный в листки. Их тридцать. Каждый день снимается один,
        верхний. Сантиметр длинный и висит. Пачка умещается в руке. Когда листков не остаётся, он
        дома.
        {strip.shortened
          ? ' Срок короче месяца, поэтому в пачке столько листков, сколько дней службы.'
          : ''}
      </p>
    </div>
  );
}
