import { useEffect, useState, type ReactNode } from 'react';

import { isFullVersion, isPhoneBrowser } from '../app/mode';
import { STORE_LINKS } from '../constants/storeLinks';
import type { WebStorage } from '../storage/schema';

import './InstallPromo.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua);
  const webkit = /WebKit/.test(ua);
  const chrome = /CriOS|Chrome/.test(ua);
  return ios && webkit && !chrome;
}

function storeButtons() {
  const items: { label: string; href: string }[] = [];
  if (STORE_LINKS.googlePlay) {
    items.push({ label: 'Google Play', href: STORE_LINKS.googlePlay });
  }
  if (STORE_LINKS.ruStore) {
    items.push({ label: 'RuStore', href: STORE_LINKS.ruStore });
  }
  if (STORE_LINKS.apk) {
    items.push({ label: 'Скачать APK', href: STORE_LINKS.apk });
  }
  if (STORE_LINKS.telegramChannel) {
    items.push({
      label: STORE_LINKS.telegramTitle,
      href: STORE_LINKS.telegramChannel,
    });
  }
  return items;
}

interface InstallPromoProps {
  storage: WebStorage;
  onDismiss?: () => void;
}

export function InstallPromo({ storage, onDismiss }: InstallPromoProps) {
  const full = isFullVersion();
  const phone = isPhoneBrowser();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (full && storage.installPromoDismissed) {
    return null;
  }

  const buttons = storeButtons();
  if (buttons.length === 0 && !phone && !full) {
    return null;
  }

  const showInstallSection = phone && !full;
  const showIosHint = showInstallSection && isIosSafari();
  const showAndroidInstall = showInstallSection && !isIosSafari() && installEvent;

  return (
    <aside className="install-promo" aria-label="Приложение и полная версия">
      {showInstallSection ? (
        <PromoBlock>
          <p className="install-promo-title">Полная версия — на экран</p>
          <p className="install-promo-body">
            Сохраните сайт на главный экран: те же даты и тема, плюс свои таймеры и настройка
            праздников.
          </p>
          {showIosHint ? (
            <p className="install-promo-hint">
              Поделиться → «На экран Домой» в Safari.
            </p>
          ) : null}
          {showAndroidInstall ? (
            <button
              type="button"
              className="install-promo-btn"
              onClick={async () => {
                await installEvent.prompt();
                setInstallEvent(null);
              }}
            >
              Сохранить на экран
            </button>
          ) : null}
          {!showIosHint && !showAndroidInstall && showInstallSection ? (
            <p className="install-promo-hint">
              В меню браузера выберите «Установить приложение» или «Добавить на главный экран».
            </p>
          ) : null}
        </PromoBlock>
      ) : null}

      {buttons.length > 0 ? (
        <PromoBlock>
          {!full ? (
            <p className="install-promo-subtitle">Или приложение</p>
          ) : (
            <p className="install-promo-subtitle">Приложение</p>
          )}
          <div className="install-promo-links">
            {buttons.map((item) => (
              <a
                key={item.href}
                className="install-promo-link"
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.label}
              </a>
            ))}
          </div>
        </PromoBlock>
      ) : null}

      {full && onDismiss ? (
        <button type="button" className="install-promo-dismiss" onClick={onDismiss}>
          Скрыть
        </button>
      ) : null}
    </aside>
  );
}

function PromoBlock({ children }: { children: ReactNode }) {
  return <div className="install-promo-block">{children}</div>;
}