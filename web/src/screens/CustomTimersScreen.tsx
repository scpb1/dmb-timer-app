import { startOfDay } from 'date-fns';
import { useState } from 'react';

import { SERVICE_TIMER_ID } from '@/types/timer';

import { ScreenHeader } from '../components/ScreenHeader';
import { asValidServiceDates, toIsoDate } from '../storage/dates';
import { ensureFullStorageFields } from '../storage/fullStorage';
import type { WebStorage } from '../storage/schema';
import { createCustomTimer } from '../utils/activeTimer';

interface CustomTimersScreenProps {
  storage: WebStorage;
  onBack: () => void;
  onChange: (patch: Partial<WebStorage>) => void;
}

export function CustomTimersScreen({ storage, onBack, onChange }: CustomTimersScreenProps) {
  const full = ensureFullStorageFields(storage);
  const timers = full.customTimers ?? [];
  const activeId = full.activeTimerId ?? SERVICE_TIMER_ID;

  const [draftName, setDraftName] = useState('');
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');

  const addTimer = () => {
    const valid = asValidServiceDates(
      draftStart ? startOfDay(new Date(draftStart + 'T12:00:00')) : null,
      draftEnd ? startOfDay(new Date(draftEnd + 'T12:00:00')) : null,
    );
    if (!valid) {
      return;
    }
    const record = createCustomTimer(
      draftName,
      toIsoDate(valid.enlistment),
      toIsoDate(valid.demobilization),
    );
    onChange({
      customTimers: [...timers, record],
      activeTimerId: record.id,
    });
    setDraftName('');
    setDraftStart('');
    setDraftEnd('');
  };

  return (
    <>
      <ScreenHeader title="Таймеры" onBack={onBack} />
      <div className="screen-main">
        <button
          type="button"
          className={`chip${activeId === SERVICE_TIMER_ID ? '' : ''}`}
          style={{
            width: '100%',
            marginBottom: 8,
            textAlign: 'left',
            borderColor:
              activeId === SERVICE_TIMER_ID ? 'var(--text-accent)' : 'var(--overlay-border)',
          }}
          onClick={() => onChange({ activeTimerId: SERVICE_TIMER_ID })}
        >
          {full.partnerName.trim() || 'Служба'} (основной)
        </button>

        <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0, display: 'grid', gap: 8 }}>
          {timers.map((timer) => (
            <li key={timer.id} className="card">
              <button
                type="button"
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: 0,
                  color: 'var(--text-primary)',
                }}
                onClick={() => onChange({ activeTimerId: timer.id })}
              >
                <div style={{ fontWeight: 600 }}>{timer.name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {timer.startDate} — {timer.endDate}
                  {activeId === timer.id ? ' · открыт' : ''}
                </div>
              </button>
              <div className="chip-row" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    const name = window.prompt('Название', timer.name);
                    if (!name) {
                      return;
                    }
                    onChange({
                      customTimers: timers.map((t) =>
                        t.id === timer.id ? { ...t, name: name.trim() || t.name } : t,
                      ),
                    });
                  }}
                >
                  Переименовать
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    const start = window.prompt('Начало (ГГГГ-ММ-ДД)', timer.startDate);
                    const end = window.prompt('Конец (ГГГГ-ММ-ДД)', timer.endDate);
                    if (!start || !end) {
                      return;
                    }
                    const valid = asValidServiceDates(
                      startOfDay(new Date(start + 'T12:00:00')),
                      startOfDay(new Date(end + 'T12:00:00')),
                    );
                    if (!valid) {
                      return;
                    }
                    onChange({
                      customTimers: timers.map((t) =>
                        t.id === timer.id
                          ? {
                              ...t,
                              startDate: toIsoDate(valid.enlistment),
                              endDate: toIsoDate(valid.demobilization),
                            }
                          : t,
                      ),
                    });
                  }}
                >
                  Даты
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    if (!window.confirm(`Удалить «${timer.name}»?`)) {
                      return;
                    }
                    const next = timers.filter((t) => t.id !== timer.id);
                    onChange({
                      customTimers: next,
                      activeTimerId:
                        activeId === timer.id ? SERVICE_TIMER_ID : activeId,
                    });
                  }}
                >
                  Удалить
                </button>
              </div>
            </li>
          ))}
        </ul>

        <p className="field-label">Новый таймер</p>
        <input
          className="field-input"
          placeholder="Название"
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
        />
        <input
          className="field-input"
          style={{ marginTop: 8 }}
          type="date"
          value={draftStart}
          onChange={(e) => setDraftStart(e.target.value)}
        />
        <input
          className="field-input"
          style={{ marginTop: 8 }}
          type="date"
          value={draftEnd}
          min={draftStart || undefined}
          onChange={(e) => setDraftEnd(e.target.value)}
        />
        <button type="button" className="btn-primary" onClick={addTimer}>
          Добавить
        </button>
      </div>
    </>
  );
}