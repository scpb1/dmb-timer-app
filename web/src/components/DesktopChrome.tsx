import { useMemo } from 'react';

import { useNow } from '../hooks/useNow';
import { isFullVersion } from '../app/mode';
import type { WebStorage } from '../storage/schema';
import { resolveActiveTimer } from '../utils/activeTimer';
import { buildServiceTimerView } from '../utils/serviceTimer';

import './DesktopChrome.css';

export type MainTab = 'timer' | 'holidays' | 'centimeter' | 'pack' | 'medals';
export type Overlay = 'theme' | 'dates' | 'timerSettings' | 'timers' | null;

const SECTION_TABS: { id: MainTab; label: string; sub: string }[] = [
  { id: 'timer', label: 'Таймер', sub: 'Сколько прошло и сколько осталось' },
  { id: 'holidays', label: 'Праздники', sub: 'Даты в сроке службы' },
];

const RITUAL_TABS: { id: MainTab; label: string; sub: string; key: string }[] = [
  { id: 'centimeter', label: 'Сантиметр', sub: 'Последние сто дней лентой', key: '3' },
  { id: 'pack', label: 'Пачка', sub: 'Тридцать листков до дома', key: '4' },
  { id: 'medals', label: 'Медали', sub: 'Отметки срока, которые приходят сами', key: '5' },
];

const TABS = [...SECTION_TABS, ...RITUAL_TABS];

function greetFor(now: Date): string {
  const hour = now.getHours();
  if (hour < 6) {
    return 'Доброй ночи';
  }
  if (hour < 12) {
    return 'Доброе утро';
  }
  if (hour < 18) {
    return 'Добрый день';
  }
  return 'Добрый вечер';
}

function formatShortDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function useTimerSnapshot(storage: WebStorage, now: Date) {
  const active = useMemo(() => resolveActiveTimer(storage), [storage]);
  const view = useMemo(
    () =>
      buildServiceTimerView(active.startIso, active.endIso, {
        kind: active.kind,
        now,
      }),
    [active, now],
  );
  return { active, view };
}

interface DesktopSidebarProps {
  storage: WebStorage;
  tab: MainTab;
  overlay: Overlay;
  onTab: (tab: MainTab) => void;
  onOpenOverlay: (overlay: Exclude<Overlay, null>) => void;
}

export function DesktopSidebar({
  storage,
  tab,
  overlay,
  onTab,
  onOpenOverlay,
}: DesktopSidebarProps) {
  const now = useNow(1000);
  const fullMode = isFullVersion();
  const { active, view } = useTimerSnapshot(storage, now);
  const { progress } = view;
  const pct = Math.min(100, Math.max(0, progress.progressPercent));

  const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const secs = pad(now.getSeconds());
  const day = now.toLocaleDateString('ru-RU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <aside className="desktop-sidebar" aria-label="Разделы">
      <div className="desktop-sidebar-brand">
        <div className="desktop-sidebar-mark" aria-hidden>
          ДМБ
        </div>
        <div>
          <div className="desktop-sidebar-title">ДМБ Таймер</div>
          <div className="desktop-sidebar-kicker">отсчёт службы</div>
        </div>
      </div>

      <div className="card desktop-sidebar-card">
        <div className="desktop-sidebar-greet">{greetFor(now)},</div>
        <div className="desktop-sidebar-name">{active.name}</div>
        <div className="desktop-sidebar-pct">
          <span className="desktop-sidebar-pct-value">{pct.toFixed(1)}%</span>
          <span className="desktop-sidebar-pct-label">срока</span>
        </div>
        <div className="desktop-sidebar-bar" aria-hidden>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="desktop-sidebar-dates">
          <div className="desktop-sidebar-date">
            <div className="desktop-sidebar-date-label">Призыв</div>
            <div className="desktop-sidebar-date-value">{formatShortDate(active.startIso)}</div>
          </div>
          <div className="desktop-sidebar-date">
            <div className="desktop-sidebar-date-label">Дембель</div>
            <div className="desktop-sidebar-date-value">{formatShortDate(active.endIso)}</div>
          </div>
        </div>
        <div className="desktop-sidebar-meta">
          <span>
            День <b>{Math.min(progress.daysPassed + (progress.phase === 'after' ? 0 : 1), Math.max(progress.totalDays, 1))}</b> из{' '}
            {progress.totalDays}
          </span>
          <span>
            осталось <b>{progress.daysLeft}</b> дн
          </span>
        </div>
      </div>

      <nav className="desktop-sidebar-nav">
        <p className="desktop-sidebar-section">Разделы</p>
        {SECTION_TABS.map((item, index) => {
          const activeTab = tab === item.id && overlay === null;
          return (
            <button
              key={item.id}
              type="button"
              className={`desktop-nav-btn${activeTab ? ' desktop-nav-btn-active' : ''}`}
              aria-current={activeTab ? 'page' : undefined}
              onClick={() => onTab(item.id)}
            >
              <span>{item.label}</span>
              <span className="desktop-nav-kbd">{index + 1}</span>
            </button>
          );
        })}

        <p className="desktop-sidebar-section" style={{ marginTop: 28 }}>
          Ещё
        </p>
        {RITUAL_TABS.map((item) => {
          const activeTab = tab === item.id && overlay === null;
          return (
            <button
              key={item.id}
              type="button"
              className={`desktop-nav-btn${activeTab ? ' desktop-nav-btn-active' : ''}`}
              aria-current={activeTab ? 'page' : undefined}
              onClick={() => onTab(item.id)}
            >
              <span>{item.label}</span>
              <span className="desktop-nav-kbd">{item.key}</span>
            </button>
          );
        })}
        {fullMode ? (
          <>
            <button
              type="button"
              className={`desktop-nav-btn${overlay === 'timers' ? ' desktop-nav-btn-active' : ''}`}
              onClick={() => onOpenOverlay('timers')}
            >
              Таймеры
            </button>
            <button
              type="button"
              className={`desktop-nav-btn${overlay === 'timerSettings' ? ' desktop-nav-btn-active' : ''}`}
              onClick={() => onOpenOverlay('timerSettings')}
            >
              Вид таймера
            </button>
          </>
        ) : null}
        <button
          type="button"
          className={`desktop-nav-btn${overlay === 'theme' ? ' desktop-nav-btn-active' : ''}`}
          onClick={() => onOpenOverlay('theme')}
        >
          Оформление
        </button>
        <button
          type="button"
          className={`desktop-nav-btn${overlay === 'dates' ? ' desktop-nav-btn-active' : ''}`}
          onClick={() => onOpenOverlay('dates')}
        >
          Даты и имя
        </button>
      </nav>

      <div className="desktop-sidebar-footer">
        <div className="desktop-sidebar-clock">
          <span className="desktop-sidebar-time">
            {clock}
            <span className="desktop-sidebar-secs">:{secs}</span>
          </span>
          <span className="desktop-sidebar-day">{day}</span>
        </div>
        <div className="desktop-sidebar-hint">Клавиши 1–5 — разделы · Esc — назад</div>
      </div>
    </aside>
  );
}

interface DesktopPageHeadProps {
  storage: WebStorage;
  tab: MainTab;
}

export function DesktopPageHead({ storage, tab }: DesktopPageHeadProps) {
  const now = useNow(1000);
  const { view } = useTimerSnapshot(storage, now);
  const meta = TABS.find((item) => item.id === tab) ?? TABS[0];
  const { progress } = view;
  const dayNum = Math.min(
    progress.daysPassed + (progress.phase === 'after' ? 0 : 1),
    Math.max(progress.totalDays, 1),
  );

  return (
    <div className="desktop-page-head">
      <div>
        <div className="desktop-page-kicker">ДМБ Таймер</div>
        <h1 className="desktop-page-title">{meta.label}</h1>
        <p className="desktop-page-sub">{meta.sub}</p>
      </div>
      <div className="desktop-page-chips">
        <span className="desktop-chip">
          день <b>{dayNum}</b> из {progress.totalDays}
        </span>
        <span className="desktop-chip desktop-chip-accent">
          осталось <b>{progress.daysLeft}</b> дн
        </span>
        <span className="desktop-chip">
          пройдено <b>{progress.progressPercent.toFixed(2)}%</b>
        </span>
      </div>
    </div>
  );
}
