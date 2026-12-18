import { useState } from 'react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';

import { buildServicePicture, formatAhead, formatMeasure, formatWhole } from '@/utils/serviceRituals';
import { formatCount } from '@/utils/inflection';

import { parseStoredDate, toIsoDate } from '../../storage/dates';
import type { WebStorage } from '../../storage/schema';
import { useServicePicture } from '../../hooks/useServicePicture';
import { QuoteLine } from './QuoteLine';
import { RitualIcon } from './RitualIcon';

type SheetTab = 'today' | 'figures';
type RitualTab = 'centimeter' | 'pack' | 'medals';

export function ServiceSheet({
  storage,
  onClose,
  onOpen,
}: {
  storage: WebStorage;
  onClose: () => void;
  onOpen: (tab: RitualTab) => void;
}) {
  const picture = useServicePicture(storage);
  const [tab, setTab] = useState<SheetTab>('today');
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
            </section>

            <section className="card">
              <p className="ritual-kicker">Сегодня</p>
              <div className="ritual-title">
                {picture.today.phase === 'before'
                  ? `До призыва ${formatAhead(picture.start.getTime() - picture.now.getTime())}`
                  : picture.today.phase === 'after'
                    ? 'Срок закрыт'
                    : `День ${picture.today.dayNumber} из ${picture.today.totalDays}`}
              </div>
              <div className="ritual-track" style={{ marginTop: 12 }}>
                <span style={{ width: `${Math.round(picture.today.dayRatio * 100)}%` }} />
              </div>
              <p className="ritual-body" style={{ marginTop: 6 }}>
                Эти сутки прошли на {Math.round(picture.today.dayRatio * 100)}%
              </p>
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

            {picture.nextMedal ? (
              <button type="button" className="card ritual-service-btn" onClick={() => onOpen('medals')}>
                <span className="ritual-row">
                  <RitualIcon name={picture.nextMedal.icon} />
                  <span>
                    <span className="ritual-kicker">Следующая медаль</span>
                    <span className="ritual-title" style={{ display: 'block' }}>
                      {picture.nextMedal.title}
                    </span>
                    <span className="ritual-body">
                      через {formatAhead(picture.nextMedal.at.getTime() - picture.now.getTime())}
                    </span>
                  </span>
                </span>
              </button>
            ) : null}

            <div className="ritual-links">
              <button type="button" className="ritual-link" onClick={() => onOpen('centimeter')}>
                <RitualIcon name="content-cut" />
                <span>
                  <span className="ritual-title">Сантиметр</span>
                  <span className="ritual-body" style={{ display: 'block' }}>
                    {formatMeasure(picture.centimeter.left)} см
                  </span>
                </span>
              </button>
              <button type="button" className="ritual-link" onClick={() => onOpen('pack')}>
                <RitualIcon name="layers-outline" />
                <span>
                  <span className="ritual-title">Пачка</span>
                  <span className="ritual-body" style={{ display: 'block' }}>
                    {formatMeasure(picture.pack.left)} лист.
                  </span>
                </span>
              </button>
            </div>

            <QuoteLine seedIndex={picture.quoteIndex} />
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
            <section className="card" style={{ display: 'grid', gap: 10 }}>
              <div className="ritual-units">
                <span />
                <span className="ritual-num" style={{ color: 'var(--text-accent)' }}>
                  Прошло
                </span>
                <span className="ritual-num">Осталось</span>
              </div>
              {picture.units.map((row) => {
                const total = row.passed + row.left;
                return (
                  <div key={row.label}>
                    <div className="ritual-units">
                      <span>{row.label}</span>
                      <b className="ritual-num">{formatWhole(row.passed)}</b>
                      <span className="ritual-num">{formatWhole(row.left)}</span>
                    </div>
                    <div className="ritual-track" style={{ marginTop: 6 }}>
                      <span style={{ width: `${total === 0 ? 0 : Math.round((row.passed / total) * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </section>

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
              <p className="ritual-title">Когда будет процент</p>
              {picture.milestones.map((mark) => (
                <div key={mark.label} className="ritual-row" style={{ marginTop: 8 }}>
                  <RitualIcon name={mark.reached ? 'check' : 'circle-outline'} size={16} />
                  <b style={{ width: 64 }}>{mark.label}</b>
                  <span className="ritual-body">{format(mark.at, 'd MMM yyyy', { locale: ru })}</span>
                </div>
              ))}
            </section>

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
