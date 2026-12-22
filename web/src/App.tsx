import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ColorThemeId } from '@/theme/tokens';

import { isFullVersion } from './app/mode';
import { BottomTabs } from './components/BottomTabs';
import { DesktopPageHead, DesktopSidebar, type MainTab, type Overlay } from './components/DesktopChrome';
import { MedalCelebration } from './components/rituals/MedalCelebration';
import { ServiceSheet } from './components/rituals/ServiceSheet';
import { ScreenHeader } from './components/ScreenHeader';
import { useMedalNotifications } from './hooks/useMedalNotifications';
import { CentimeterScreen } from './screens/CentimeterScreen';
import { CustomTimersScreen } from './screens/CustomTimersScreen';
import { DatesScreen } from './screens/DatesScreen';
import { HolidaysScreen } from './screens/HolidaysScreen';
import { MedalsScreen } from './screens/MedalsScreen';
import { PackScreen } from './screens/PackScreen';
import { StartScreen } from './screens/StartScreen';
import { ThemeScreen } from './screens/ThemeScreen';
import { TimerSettingsScreen } from './screens/TimerSettingsScreen';
import { TimerScreen } from './screens/TimerScreen';
import { ensureFullStorageFields } from './storage/fullStorage';
import { hasValidServiceDates, type WebStorage } from './storage/schema';
import { useWebStorage } from './storage/useWebStorage';
import { WebThemeProvider } from './theme/WebThemeProvider';

const BOTTOM_TABS = [
  { id: 'timer', label: 'Таймер' },
  { id: 'holidays', label: 'Праздники' },
  { id: 'more', label: 'Ещё' },
] as const;

const PAGE_TITLE: Record<MainTab, string> = {
  timer: 'ДМБ Таймер',
  holidays: 'Праздники',
  centimeter: 'Сантиметр',
  pack: 'Пачка',
  medals: 'Медали',
};

const MORE_ITEMS: { id: MainTab; title: string; hint: string }[] = [
  { id: 'centimeter', title: 'Сантиметр', hint: 'Последние сто дней лентой' },
  { id: 'pack', title: 'Пачка', hint: 'Тридцать листков до дома' },
  { id: 'medals', title: 'Медали', hint: 'Отметки срока, которые приходят сами' },
];

const RITUAL_TABS = new Set<MainTab>(['centimeter', 'pack', 'medals']);
const SHOW_SERVICE_BUTTON = false;

function MainApp({
  storage,
  patch,
}: {
  storage: WebStorage;
  patch: ReturnType<typeof useWebStorage>['patch'];
}) {
  const fullMode = useMemo(() => isFullVersion(), []);
  const [tab, setTab] = useState<MainTab>('timer');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);

  const ready = hasValidServiceDates(storage);

  const patchFull = (partial: Partial<WebStorage>) => {
    if (!fullMode) {
      return;
    }
    patch((prev) => ensureFullStorageFields({ ...prev, ...partial }));
  };

  const timerSettings = fullMode ? ensureFullStorageFields(storage).timerSettings : undefined;

  const patchTimerSettings = (timerSettings: WebStorage['timerSettings']) => {
    patchFull({ timerSettings });
  };

  const onThemeSelect = (themeId: ColorThemeId) => {
    patch({ themeId });
  };

  const openTab = (next: MainTab) => {
    setTab(next);
    setOverlay(null);
    setMoreOpen(false);
    setServiceOpen(false);
  };

  const onNotifyCursor = useCallback(
    (cursor: number) => {
      patch({ medalNotifyCursor: cursor });
    },
    [patch],
  );
  useMedalNotifications(storage, onNotifyCursor);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Escape' && overlay) {
        setOverlay(null);
        return;
      }
      if (overlay) {
        return;
      }
      if (event.key === '1') {
        openTab('timer');
      } else if (event.key === '2') {
        openTab('holidays');
      } else if (event.key === '3') {
        openTab('centimeter');
      } else if (event.key === '4') {
        openTab('pack');
      } else if (event.key === '5') {
        openTab('medals');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, overlay]);

  if (!ready) {
    return (
      <div className="app-shell app-shell-setup">
        <div className="app-column">
          <StartScreen
            storage={storage}
            onComplete={(data) => {
              patch(data);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell app-shell-ready">
      <DesktopSidebar
        storage={storage}
        tab={tab}
        overlay={overlay}
        onTab={openTab}
        onOpenOverlay={setOverlay}
      />

      <div className="app-stage">
        <div className="app-column">
          <div className="mobile-chrome">
            <ScreenHeader
              title={PAGE_TITLE[tab]}
              right={
                <>
                  {fullMode ? (
                    <>
                      <button
                        type="button"
                        className="header-icon-btn"
                        aria-label="Таймеры"
                        onClick={() => setOverlay('timers')}
                      >
                        ⏱
                      </button>
                      <button
                        type="button"
                        className="header-icon-btn"
                        aria-label="Настройки таймера"
                        onClick={() => setOverlay('timerSettings')}
                      >
                        ⚙
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    className="header-icon-btn"
                    aria-label="Оформление"
                    onClick={() => setOverlay('theme')}
                  >
                    ◐
                  </button>
                  <button
                    type="button"
                    className="header-icon-btn"
                    aria-label="Даты и имя"
                    onClick={() => setOverlay('dates')}
                  >
                    📅
                  </button>
                </>
              }
            />
          </div>

          {overlay ? null : <DesktopPageHead storage={storage} tab={tab} />}

          <main className="screen-main">
            {tab === 'timer' ? (
              <TimerScreen
                storage={storage}
                fullMode={fullMode}
                timerSettings={timerSettings}
                onTimerSettingsChange={patchTimerSettings}
                onDismissInstallPromo={
                  fullMode ? () => patchFull({ installPromoDismissed: true }) : undefined
                }
                onOpenService={SHOW_SERVICE_BUTTON ? () => setServiceOpen(true) : undefined}
              />
            ) : null}
            {tab === 'holidays' ? (
              <HolidaysScreen
                storage={storage}
                fullMode={fullMode}
                onHolidaysChange={fullMode ? (holidays) => patchFull({ holidays }) : undefined}
              />
            ) : null}
            {tab === 'centimeter' ? <CentimeterScreen storage={storage} /> : null}
            {tab === 'pack' ? <PackScreen storage={storage} /> : null}
            {tab === 'medals' ? (
              <MedalsScreen
                storage={storage}
                onNotifications={(enabled) =>
                  patch({
                    medalNotificationsEnabled: enabled,
                    medalNotifyCursor: enabled ? Date.now() : storage.medalNotifyCursor,
                  })
                }
              />
            ) : null}
          </main>

          <div className="mobile-chrome">
            {moreOpen ? (
              <div className="more-sheet" role="menu" aria-label="Ещё">
                {MORE_ITEMS.map((item) => (
                  <button key={item.id} type="button" onClick={() => openTab(item.id)}>
                    {item.title}
                    <small>{item.hint}</small>
                  </button>
                ))}
              </div>
            ) : null}
            <BottomTabs
              tabs={[...BOTTOM_TABS]}
              activeId={RITUAL_TABS.has(tab) || moreOpen ? 'more' : tab}
              onChange={(id) => {
                if (id === 'more') {
                  setMoreOpen((open) => !open);
                  return;
                }
                openTab(id as MainTab);
              }}
            />
          </div>
        </div>

        {overlay === 'theme' ? (
          <div className="screen-overlay">
            <div className="app-column">
              <ThemeScreen
                themeId={storage.themeId}
                onBack={() => setOverlay(null)}
                onSelect={onThemeSelect}
              />
            </div>
          </div>
        ) : null}

        {overlay === 'dates' ? (
          <div className="screen-overlay">
            <div className="app-column">
              <DatesScreen
                storage={storage}
                onBack={() => setOverlay(null)}
                onSave={(data) => patch(data)}
              />
            </div>
          </div>
        ) : null}

        {overlay === 'timerSettings' && fullMode ? (
          <div className="screen-overlay">
            <div className="app-column">
              <TimerSettingsScreen
                storage={storage}
                onBack={() => setOverlay(null)}
                onSave={(settings) => {
                  patchTimerSettings(settings);
                }}
              />
            </div>
          </div>
        ) : null}

        {overlay === 'timers' && fullMode ? (
          <div className="screen-overlay">
            <div className="app-column">
              <CustomTimersScreen
                storage={storage}
                onBack={() => setOverlay(null)}
                onChange={(partial) => patchFull(partial)}
              />
            </div>
          </div>
        ) : null}
      </div>

      {SHOW_SERVICE_BUTTON && serviceOpen ? (
        <ServiceSheet storage={storage} onClose={() => setServiceOpen(false)} />
      ) : null}
      <MedalCelebration
        storage={storage}
        onSeen={(count) => patch({ medalsSeenCount: count })}
        onOpenMedals={() => openTab('medals')}
      />
    </div>
  );
}

export default function App() {
  const { storage, patch } = useWebStorage();

  useEffect(() => {
    if (isFullVersion()) {
      patch((prev) => ensureFullStorageFields(prev));
    }
  }, [patch]);

  return (
    <WebThemeProvider themeId={storage.themeId} onThemeIdChange={(themeId) => patch({ themeId })}>
      <MainApp storage={storage} patch={patch} />
    </WebThemeProvider>
  );
}
