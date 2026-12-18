import { useState } from 'react';

import { SERVICE_QUOTES } from '@/utils/serviceRituals';

import { RitualIcon } from './RitualIcon';

export function QuoteLine({ seedIndex }: { seedIndex: number }) {
  const [shift, setShift] = useState(0);
  const line = SERVICE_QUOTES[(seedIndex + shift) % SERVICE_QUOTES.length] ?? SERVICE_QUOTES[0];

  return (
    <div className="card">
      <div className="ritual-quote-head">
        <p className="ritual-kicker">Строка дня</p>
        <button
          type="button"
          className="ritual-icon-btn"
          aria-label="Другая строка"
          onClick={() => setShift((value) => value + 1)}
        >
          <RitualIcon name="refresh" size={18} />
        </button>
      </div>
      <p className="ritual-title">«{line}»</p>
    </div>
  );
}
