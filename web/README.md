# ДМБ Таймер — веб

Отдельное веб-приложение рядом с Expo-проектом. Логика таймера и праздников импортируется из `../src` (чистые функции).

## Запуск

```bash
cd web
npm install
npm run dev
```

## Режимы

- **Простая версия** — обычная вкладка.
- **Полная версия** — установленное PWA на телефоне (`display-mode: standalone`) или локально `?full=1` только в dev-сборке (`npm run dev`).

## Сборка

```bash
npm run build
npm run preview
```

PWA: манифест и service worker генерируются при `build` / `preview` (vite-plugin-pwa).

## Данные

`localStorage`, ключ `dmb-timer-web`, схема версии 1. Синхронизации нет.