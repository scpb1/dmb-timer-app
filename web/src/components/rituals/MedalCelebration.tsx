import { useEffect, useRef, useState } from 'react';

import { buildServicePicture, nextMedalSighting } from '@/utils/serviceRituals';

import { parseStoredDate } from '../../storage/dates';
import type { WebStorage } from '../../storage/schema';
import { RitualIcon } from './RitualIcon';

const COLORS = ['var(--text-accent)', 'var(--text-primary)', 'var(--text-secondary)'];

export function MedalCelebration({
  storage,
  onSeen,
  onOpenMedals,
}: {
  storage: WebStorage;
  onSeen: (count: number) => void;
  onOpenMedals: () => void;
}) {
  const [toast, setToast] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const [burstVisible, setBurstVisible] = useState(false);
  const announced = useRef('');

  useEffect(() => {
    if (!storage.enlistmentDate || !storage.demobilizationDate) {
      return;
    }
    const picture = buildServicePicture(
      parseStoredDate(storage.enlistmentDate),
      parseStoredDate(storage.demobilizationDate),
      new Date(),
    );
    const raw = storage.medalsSeenCount == null ? null : String(storage.medalsSeenCount);
    const sighting = nextMedalSighting(raw, picture.medals);
    if (sighting.persist && storage.medalsSeenCount !== sighting.seen) {
      onSeen(sighting.seen);
    }
    if (sighting.freshTitles.length === 0) {
      return;
    }
    const key = sighting.freshTitles.join('|');
    if (announced.current === key) {
      return;
    }
    announced.current = key;
    const latest = sighting.freshTitles[sighting.freshTitles.length - 1] ?? 'Новая медаль';
    const extra = sighting.freshTitles.length - 1;
    setToast(extra > 0 ? `${latest} и ещё ${extra}` : latest);
    setBurst((value) => value + 1);
  }, [onSeen, storage.demobilizationDate, storage.enlistmentDate, storage.medalsSeenCount]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (burst === 0) {
      return;
    }
    setBurstVisible(true);
    const timer = window.setTimeout(() => setBurstVisible(false), 1700);
    return () => window.clearTimeout(timer);
  }, [burst]);

  return (
    <>
      {burstVisible ? (
        <div className="ritual-confetti" aria-hidden>
          {Array.from({ length: 28 }, (_, index) => (
            <i
              key={`${burst}-${index}`}
              style={{
                left: `${(index * 37) % 100}%`,
                background: COLORS[index % COLORS.length],
                animationDelay: `${(index % 8) * 40}ms`,
              }}
            />
          ))}
        </div>
      ) : null}
      {toast ? (
        <button type="button" className="ritual-toast" onClick={onOpenMedals}>
          <span style={{ color: 'var(--text-accent)' }}>
            <RitualIcon name="medal-outline" size={26} />
          </span>
          <span>
            <span className="ritual-kicker" style={{ color: 'var(--text-accent)' }}>
              Новая медаль
            </span>
            <span className="ritual-title" style={{ display: 'block' }}>
              {toast}
            </span>
          </span>
        </button>
      ) : null}
    </>
  );
}
