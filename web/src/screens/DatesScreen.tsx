import { startOfDay } from 'date-fns';
import { useMemo, useState } from 'react';

import { SERVICE_DURATION_PRESETS } from '@/constants';

import { ScreenHeader } from '../components/ScreenHeader';
import {
  asValidServiceDates,
  demobilizationFromPreset,
  parseStoredDate,
  toIsoDate,
} from '../storage/dates';
import type { WebStorage } from '../storage/schema';

interface DatesScreenProps {
  storage: WebStorage;
  onBack: () => void;
  onSave: (patch: Pick<WebStorage, 'enlistmentDate' | 'demobilizationDate' | 'partnerName'>) => void;
}

export function DatesScreen({ storage, onBack, onSave }: DatesScreenProps) {
  const [enlistment, setEnlistment] = useState<Date | null>(
    storage.enlistmentDate ? parseStoredDate(storage.enlistmentDate) : null,
  );
  const [demobilization, setDemobilization] = useState<Date | null>(
    storage.demobilizationDate ? parseStoredDate(storage.demobilizationDate) : null,
  );
  const [partnerName, setPartnerName] = useState(storage.partnerName);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(
    () => asValidServiceDates(enlistment, demobilization) !== null,
    [enlistment, demobilization],
  );

  const save = () => {
    const valid = asValidServiceDates(enlistment, demobilization);
    if (!valid) {
      setError('Дембель не раньше призыва, обе даты обязательны.');
      return;
    }
    onSave({
      enlistmentDate: toIsoDate(valid.enlistment),
      demobilizationDate: toIsoDate(valid.demobilization),
      partnerName: partnerName.trim(),
    });
    onBack();
  };

  return (
    <>
      <ScreenHeader title="Даты и имя" onBack={onBack} />
      <div className="screen-main">
        <label className="field-label" htmlFor="dates-enlistment">
          Дата призыва
        </label>
        <input
          id="dates-enlistment"
          className="field-input"
          type="date"
          value={enlistment ? toIsoDate(enlistment) : ''}
          onChange={(e) => {
            const value = e.target.value;
            setEnlistment(value ? startOfDay(new Date(value + 'T12:00:00')) : null);
          }}
        />

        <label className="field-label" htmlFor="dates-demobilization" style={{ marginTop: 16 }}>
          Дата дембеля
        </label>
        <input
          id="dates-demobilization"
          className="field-input"
          type="date"
          value={demobilization ? toIsoDate(demobilization) : ''}
          min={enlistment ? toIsoDate(enlistment) : undefined}
          onChange={(e) => {
            const value = e.target.value;
            setDemobilization(value ? startOfDay(new Date(value + 'T12:00:00')) : null);
          }}
        />

        <p className="hint" style={{ marginTop: 8, marginBottom: 0 }}>
          или срок от даты призыва
        </p>
        <div className="chip-row">
          {SERVICE_DURATION_PRESETS.map((preset) => (
            <button
              key={preset.days}
              type="button"
              className="chip"
              onClick={() => {
                if (!enlistment) {
                  setError('Сначала дата призыва');
                  return;
                }
                setError(null);
                setDemobilization(demobilizationFromPreset(enlistment, preset.days));
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <label className="field-label" htmlFor="dates-partner" style={{ marginTop: 16 }}>
          Имя на таймере
        </label>
        <input
          id="dates-partner"
          className="field-input"
          type="text"
          value={partnerName}
          maxLength={80}
          onChange={(e) => setPartnerName(e.target.value)}
        />

        {error ? (
          <p className="hint" style={{ color: 'var(--text-accent)' }}>
            {error}
          </p>
        ) : null}

        <button type="button" className="btn-primary" disabled={!canSubmit} onClick={save}>
          Сохранить
        </button>
      </div>
    </>
  );
}