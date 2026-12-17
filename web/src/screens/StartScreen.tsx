import { startOfDay } from 'date-fns';
import { useMemo, useState } from 'react';

import { SERVICE_DURATION_PRESETS } from '@/constants';
import type { ColorThemeId } from '@/theme/tokens';

import { ColorThemePicker } from '../components/ColorThemePicker';
import {
  asValidServiceDates,
  demobilizationFromPreset,
  toIsoDate,
} from '../storage/dates';
import type { WebStorage } from '../storage/schema';

interface StartScreenProps {
  storage: WebStorage;
  onComplete: (patch: Pick<WebStorage, 'enlistmentDate' | 'demobilizationDate' | 'partnerName' | 'themeId'>) => void;
}

export function StartScreen({ storage, onComplete }: StartScreenProps) {
  const [enlistment, setEnlistment] = useState<Date | null>(
    storage.enlistmentDate ? new Date(storage.enlistmentDate + 'T12:00:00') : null,
  );
  const [demobilization, setDemobilization] = useState<Date | null>(
    storage.demobilizationDate ? new Date(storage.demobilizationDate + 'T12:00:00') : null,
  );
  const [partnerName, setPartnerName] = useState(storage.partnerName);
  const [themeId, setThemeId] = useState<ColorThemeId>(storage.themeId);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(
    () => asValidServiceDates(enlistment, demobilization) !== null,
    [enlistment, demobilization],
  );

  const handleSubmit = () => {
    const valid = asValidServiceDates(enlistment, demobilization);
    if (!valid) {
      setError('Укажите дату призыва и дембеля. Дембель не раньше призыва.');
      return;
    }
    setError(null);
    onComplete({
      enlistmentDate: toIsoDate(valid.enlistment),
      demobilizationDate: toIsoDate(valid.demobilization),
      partnerName: partnerName.trim(),
      themeId,
    });
  };

  const applyPreset = (days: number) => {
    if (!enlistment) {
      setError('Сначала выберите дату призыва');
      return;
    }
    setError(null);
    setDemobilization(demobilizationFromPreset(enlistment, days));
  };

  return (
    <div className="screen-main" style={{ paddingTop: 8 }}>
      <h2 className="start-title">ДМБ Таймер</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Данные остаются в этом браузере на этом устройстве.
      </p>

      <label className="field-label" htmlFor="enlistment">
        Дата призыва
      </label>
      <input
        id="enlistment"
        className="field-input"
        type="date"
        value={enlistment ? toIsoDate(enlistment) : ''}
        onChange={(e) => {
          const value = e.target.value;
          setEnlistment(value ? startOfDay(new Date(value + 'T12:00:00')) : null);
        }}
      />

      <label className="field-label" htmlFor="demobilization" style={{ marginTop: 16 }}>
        Дата дембеля
      </label>
      <input
        id="demobilization"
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
            onClick={() => applyPreset(preset.days)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <label className="field-label" htmlFor="partner" style={{ marginTop: 16 }}>
        Имя (по желанию)
      </label>
      <input
        id="partner"
        className="field-input"
        type="text"
        placeholder="Как обращаться на таймере"
        value={partnerName}
        maxLength={80}
        onChange={(e) => setPartnerName(e.target.value)}
      />

      <p className="field-label" style={{ marginTop: 20 }}>
        Тема
      </p>
      <ColorThemePicker themeId={themeId} onSelect={setThemeId} />

      {error ? (
        <p className="hint" style={{ color: 'var(--text-accent)' }}>
          {error}
        </p>
      ) : null}

      <button type="button" className="btn-primary" disabled={!canSubmit} onClick={handleSubmit}>
        Открыть таймер
      </button>
    </div>
  );
}