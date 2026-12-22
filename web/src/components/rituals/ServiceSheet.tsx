import { useState } from 'react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { buildServicePicture, formatAhead, formatMeasure, formatWhole } from '@/utils/serviceRituals';
import type { RankStep, RankView, UnitId, UnitRow } from '@/utils/serviceRituals';
import { formatCount, inflect, type InflectableNoun } from '@/utils/inflection';

import { parseStoredDate, toIsoDate } from '../../storage/dates';
import type { WebStorage } from '../../storage/schema';
import { useServicePicture } from '../../hooks/useServicePicture';
import { RitualIcon } from './RitualIcon';

type SheetTab = 'today' | 'figures';

const UNIT_NOUN: Record<UnitId, InflectableNoun> = {
  months: 'month',
  weeks: 'week',
  days: 'day',
  hours: 'hour',
  minutes: 'minute',
  seconds: 'second',
};

function rankWhen(step: RankStep): string {
  if (step.isCurrent) {
    return 'сейчас';
  }
  return `${step.reached ? '' : 'с '}${format(step.at, 'd MMM yyyy', { locale: ru })}`.trim();
}

function RankLadder({ rank }: { rank: RankView }) {
  return (
    <div className="ritual-ladder">
      {rank.ladder.map((step) => (
        <div
          key={step.id}
          className={`ritual-ladder-row${step.isCurrent ? ' is-current' : step.reached ? ' is-done' : ''}`}
        >
          <RitualIcon
            name={step.isCurrent ? 'circle' : step.reached ? 'check' : 'circle-outline'}
            size={14}
          />
          <b>{step.name}</b>
          <span>{rankWhen(step)}</span>
        </div>
      ))}
    </div>
  );
}

function unitAmount(value: number, id: UnitId): number {
  if (id === 'seconds') {
    return Math.max(0, Math.floor(value));
  }
  return Math.round(value);
}

function UnitColumn({
  title,
  units,
  side,
  accent,
}: {
  title: string;
  units: UnitRow[];
  side: 'passed' | 'left';
  accent?: boolean;
}) {
  const rows = units.filter((row) => row.id !== 'days');

  return (
    <section className={`card ritual-unit-col${accent ? ' is-accent' : ''}`}>
      <p className="ritual-kicker">{title}</p>
      {rows.map((row) => {
        const amount = unitAmount(row[side], row.id);
        return (
          <div key={row.id} className="ritual-unit-row">
            <div className="ritual-unit-value">{formatWhole(amount)}</div>
            <div className="ritual-unit-label">{inflect(amount, UNIT_NOUN[row.id])}</div>
          </div>
        );
      })}
    </section>
  );
}

export function ServiceSheet({
  storage,
  onClose,
}: {
  storage: WebStorage;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<SheetTab>('today');
  const picture = useServicePicture(storage, tab === 'figures' ? 1000 : 30_000);
  const [previewIso, setPreviewIso] = useState(() => toIsoDate(new Date()));

  if (!picture || !storage.enlistmentDate || !storage.demobilizationDate) {
    return null;
  }

  const preview = buildServicePicture(
    parseStoredDate(storage.enlistmentDate),
    parseStoredDate(storage.demobilizationDate),
    parseStoredDate(previewIso),
  );

  return (
    <div className="ritual-sheet-root" role="presentation" onClick={onClose}>
      <div
        className="ritual-sheet"
        role="dialog"
        aria-label="Служба"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="ritual-sheet-handle" />
        <div className="ritual-sheet-head">
          <h2>Служба</h2>
          <button type="button" className="ritual-icon-btn" aria-label="Закрыть" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="chip-row" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className="chip"
            aria-pressed={tab === 'today'}
            onClick={() => setTab('today')}
          >
            Сегодня
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={tab === 'figures'}
            onClick={() => setTab('figures')}
          >
            Цифры
          </button>
        </div>

        {tab === 'today' ? (
          <div className="ritual-stack">
            <section className="card">
              <p className="ritual-kicker">Звание</p>
              <div className="ritual-row">
                <RitualIcon name={picture.rank.icon} size={28} />
                <div>
                  <div className="ritual-title">{picture.rank.name}</div>
                  <p className="ritual-body">{picture.rank.description}</p>
                </div>
              </div>
              {picture.rank.nextName && picture.rank.nextAt ? (
                <div style={{ marginTop: 12 }}>
                  <div className="ritual-track">
                    <span style={{ width: `${Math.round(picture.rank.segment * 100)}%` }} />
                  </div>
                  <p className="ritual-body" style={{ marginTop: 6 }}>
                    Дальше «{picture.rank.nextName}» через{' '}
                    {formatAhead(picture.rank.nextAt.getTime() - picture.now.getTime())}
                  </p>
                </div>
              ) : null}
              <RankLadder rank={picture.rank} />
            </section>

            <section className="card">
              <p className="ritual-kicker">У него по распорядку</p>
              {picture.phase === 'active' ? (
                <div className="ritual-row" style={{ marginTop: 8 }}>
                  <RitualIcon name={picture.routine.currentIcon} />
                  <div>
                    <div className="ritual-title">{picture.routine.currentName}</div>
                    <p className="ritual-body">
                      Дальше {picture.routine.nextName.toLowerCase()} через{' '}
                      {formatAhead(picture.routine.nextAt.getTime() - picture.now.getTime())}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="ritual-body">
                  {picture.phase === 'before'
                    ? 'Распорядок появится в день призыва.'
                    : 'Распорядок остался там. Здесь уже дом.'}
                </p>
              )}
            </section>
          </div>
        ) : (
          <div className="ritual-stack">
            <p className="ritual-kicker">
              {picture.phase === 'before'
                ? 'До дня призыва'
                : picture.phase === 'after'
                  ? 'Срок закрыт'
                  : 'Отслужено и ещё впереди'}
            </p>
            <div className="ritual-split">
              <UnitColumn title="Прошло" units={picture.units} side="passed" accent />
              <UnitColumn title="Осталось" units={picture.units} side="left" />
            </div>

            {picture.fun.length > 0 ? (
              <div className="ritual-fun">
                {picture.fun.map((item) => (
                  <div key={item.label} className="card">
                    <RitualIcon name={item.icon} size={18} />
                    <div className="ritual-title">{formatWhole(item.value)}</div>
                    <div className="ritual-kicker">{item.label}</div>
                  </div>
                ))}
              </div>
            ) : null}

            <section className="card">
              <label className="field-label" htmlFor="service-preview-date">
                На другую дату
              </label>
              <input
                id="service-preview-date"
                className="field-input"
                type="date"
                value={previewIso}
                onChange={(event) => {
                  if (event.target.value) {
                    setPreviewIso(event.target.value);
                  }
                }}
              />
              <div className="ritual-facts" style={{ marginTop: 12 }}>
                <div>
                  <div className="ritual-title">{formatMeasure(preview.ratio * 100)}%</div>
                  <div className="ritual-kicker">пройдено</div>
                </div>
                <div>
                  <div className="ritual-title">
                    {preview.phase === 'after'
                      ? formatAhead(preview.now.getTime() - preview.end.getTime())
                      : preview.phase === 'before'
                        ? formatAhead(preview.start.getTime() - preview.now.getTime())
                        : formatCount(preview.daysLeft, 'day')}
                  </div>
                  <div className="ritual-kicker">
                    {preview.phase === 'after' ? 'после' : 'осталось'}
                  </div>
                </div>
                <div>
                  <div className="ritual-title">{preview.rank.name}</div>
                  <div className="ritual-kicker">звание</div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
