import { useState } from 'react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { formatAhead, type MedalView } from '@/utils/serviceRituals';

import { QuoteLine } from '../components/rituals/QuoteLine';
import { RitualIcon } from '../components/rituals/RitualIcon';
import { useServicePicture } from '../hooks/useServicePicture';
import type { WebStorage } from '../storage/schema';

type MedalFilter = 'all' | 'earned' | 'ahead';

function medalWhen(medal: MedalView): string {
  if (medal.id === 'last-hour') {
    return format(medal.at, 'd MMMM, HH:mm', { locale: ru });
  }
  return format(medal.at, 'd MMMM yyyy', { locale: ru });
}

interface MedalsScreenProps {
  storage: WebStorage;
  onNotifications: (enabled: boolean) => void;
}

export function MedalsScreen({ storage, onNotifications }: MedalsScreenProps) {
  const picture = useServicePicture(storage);
  const [filter, setFilter] = useState<MedalFilter>('all');
  if (!picture) {
    return null;
  }

  const visible = picture.medals.filter((medal) => {
    if (filter === 'earned') {
      return medal.earned;
    }
    if (filter === 'ahead') {
      return !medal.earned;
    }
    return true;
  });
  const ratio = picture.medals.length === 0 ? 0 : picture.earnedMedalCount / picture.medals.length;
  const supported = typeof Notification !== 'undefined';

  const toggleNotes = async () => {
    if (storage.medalNotificationsEnabled) {
      onNotifications(false);
      return;
    }
    if (!supported) {
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      onNotifications(true);
    }
  };

  return (
    <div className="ritual-stack">
      <section className="card">
        <p className="ritual-count">
          <span style={{ color: 'var(--text-accent)' }}>{picture.earnedMedalCount}</span>
          <span style={{ color: 'var(--text-secondary)', fontSize: 24 }}> из {picture.medals.length}</span>
        </p>
        <p className="ritual-body" style={{ margin: '6px 0 12px' }}>
          {picture.rank.waiting ? picture.rank.name : `Сейчас звание «${picture.rank.name}»`}
        </p>
        <div className="ritual-track" aria-hidden>
          <span style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
      </section>

      <div className="chip-row" role="tablist" aria-label="Медали">
        {(
          [
            ['all', 'Все'],
            ['earned', 'Уже'],
            ['ahead', 'Дальше'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="chip"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            style={filter === id ? { borderColor: 'var(--text-accent)', color: 'var(--text-accent)' } : undefined}
          >
            {label}
          </button>
        ))}
      </div>

      {picture.nextMedal ? (
        <section className="card">
          <p className="ritual-kicker">Следующая</p>
          <div className="ritual-row" style={{ marginTop: 8 }}>
            <RitualIcon name={picture.nextMedal.icon} />
            <div>
              <div className="ritual-title">{picture.nextMedal.title}</div>
              <p className="ritual-body">
                {medalWhen(picture.nextMedal)} · через{' '}
                {formatAhead(picture.nextMedal.at.getTime() - picture.now.getTime())}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      <div className="ritual-list">
        {visible.length === 0 ? (
          <p className="ritual-note">{filter === 'earned' ? 'Пока ни одной.' : 'Впереди медалей нет.'}</p>
        ) : (
          visible.map((medal) => (
            <article key={medal.id} className="card ritual-row">
              <RitualIcon name={medal.earned ? medal.icon : 'lock-outline'} />
              <div className="ritual-grow">
                <div className="ritual-title">{medal.title}</div>
                <p className="ritual-body">{medal.description}</p>
                <p className="ritual-body">
                  {medal.earned ? 'Уже · ' : ''}
                  {medalWhen(medal)}
                </p>
              </div>
            </article>
          ))
        )}
      </div>

      <QuoteLine seedIndex={picture.quoteIndex} />

      <button type="button" className="card ritual-service-btn" onClick={() => void toggleNotes()}>
        <span>
          <span className="ritual-title">
            {storage.medalNotificationsEnabled ? 'Уведомления включены' : 'Напоминать о медалях'}
          </span>
          <span className="ritual-body" style={{ display: 'block' }}>
            {supported
              ? 'Браузер напомнит в 9:00, пока вкладка открыта, и догонит пропущенное при возвращении.'
              : 'Этот браузер не показывает уведомления.'}
          </span>
        </span>
      </button>
    </div>
  );
}
