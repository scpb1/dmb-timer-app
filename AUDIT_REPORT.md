# Технический аудит web

Дата 18 декабря 2026. Область – каталог `web/` и чистые модули `src/`, которые веб реально импортирует. Код Expo-приложения и бота не менялся, в `web/` тоже ничего не правилось.

## Как устроен web

Отдельное Vite + React SPA рядом с Expo-проектом. Сборка не гоняет React Native: алиас `@` смотрит на `../src`, а `@/utils/eventGlyphs` подменён шимом. Логика прогресса и праздников берётся из общих чистых функций. Данные только в `localStorage`, синхронизации с приложением нет.

| Слой | Файлы | Роль |
| --- | --- | --- |
| Запуск | `web/index.html`, `web/src/main.tsx`, `web/vite.config.ts` | Vite, PWA, точка входа |
| Режим | `web/src/app/mode.ts` | Простая вкладка vs полная PWA |
| Оболочка | `web/src/App.tsx`, `components/ScreenHeader.tsx`, `BottomTabs.tsx` | Вкладки, оверлеи настроек |
| Экраны | `web/src/screens/*` | Старт, таймер, праздники, даты, тема, свои таймеры |
| Данные | `web/src/storage/*` | Схема v1, чтение/запись, даты |
| Таймер | `web/src/utils/{serviceTimer,activeTimer,upcomingHoliday,nearestHoliday}.ts` | Сборка вида, активный таймер, карточка праздника |
| Тема | `web/src/theme/*` + `@/theme/themes` | CSS-переменные из палитры приложения |
| Общее | `@/utils/timer/*`, `@/utils/holidayCalculations.ts`, `@/types/*` | Прогресс, праздники, типы |

Зависимости (`web/package.json`): `react` 18.3, `react-dom` 18.3, `date-fns` 4. Сборка – Vite 5.4, TypeScript 5.6 со `strict: true`, `vite-plugin-pwa` 2.0. Роутера, своего стейт-менеджера и тестов в `web/` нет.

Режимы (как в `web/README.md`):

- **Простая версия** – обычная вкладка: даты, имя, тема, таймер службы, список праздников без правок.
- **Полная версия** – PWA на телефоне (`display-mode: standalone`) или `?full=1` только в `npm run dev`: свои таймеры, вид таймера, правки праздников.

Что уже сделано аккуратно и трогать без причины не нужно:

- Даты в схеме режутся регулярным выражением `YYYY-MM-DD` (`schema.ts`, 57–61).
- Тема проверяется через `isColorThemeId`, битый JSON не роняет парсер – `catch` возвращает дефолт (`schema.ts`, 64–130).
- Внешние ссылки в промо открываются с `rel="noopener noreferrer"` (`InstallPromo.tsx`, 120–126).
- Флаг полной версии в проде нельзя включить query-параметром: `?full=1` живёт только в `import.meta.env.DEV` (`mode.ts`, 7–12).
- Кольцо таймера не рисует по сегменту на каждый день службы: и дни, и проценты – 100 долей (`src/utils/timer/progress.ts`, 44–46).
- Шима `eventGlyphs.ts` достаточно, чтобы `holidayCalculations` не тянул `@expo/vector-icons`.

Ниже только проблемы. Приоритет High – потеря данных, белый экран, сломанный «живой» таймер или полная версия, которая не открывается на целевом устройстве. Medium – заметный сбой для части людей или дорогая/хрупкая конструкция. Low – путаница, мёртвый код, редкий край.

---

## 1. Критические баги и потенциальные краши

### 1.1. Битый `localStorage` затирается дефолтом при первом же монтировании

**Приоритет** High

**Где** `web/src/storage/useWebStorage.ts` 11–16 и 22–28, `web/src/storage/schema.ts` 70–74 и 128–130

`readStorage` при любой ошибке `localStorage.getItem` или при `schemaVersion !== 1` отдаёт `createDefaultStorage()`. Следующий `useEffect` всегда пишет текущий стейт обратно в `dmb-timer-web`.

Цепочка:

1. Пользователь накопил даты, имя, свои таймеры.
2. JSON чуть поехал, либо завтра схему поднимут до 2 без миграции.
3. `parseStorage` возвращает пустую заготовку.
4. Эффект записывает её поверх. Старые данные не восстановить.

Миграции нет: несовпадение версии – это не «оставить как есть и показать заглушку», а полное обнуление.

**План**

- Не писать в `localStorage`, пока чтение не удалось или версия неизвестна. Держать сырую строку отдельно.
- При `schemaVersion !== STORAGE_SCHEMA_VERSION` пытаться мигрировать; при неудаче показать экран «данные не прочитались» с экспортом сырого JSON, а не молча класть дефолт.
- Писать только после успешного пользовательского изменения, не на стартовом эффекте «прочитали → сразу сериализовали».

### 1.2. Таймер показывает часы, минуты и секунды, но ни разу не тикает

**Приоритет** High

**Где** `web/src/screens/TimerScreen.tsx` 68–74, `web/src/utils/serviceTimer.ts` 31–40, `src/utils/timer/statCards.ts` 46–51, `src/utils/timer/time.ts` 86–91, `src/hooks/useServiceTimer.ts` 405–430

На плашках «прошло / осталось» в режиме дней выводятся часы, минуты и секунды (`formatTimeBreakdownLines`). Доля кольца в процентах считается по миллисекундам (`serviceElapsedProgressRatio`). Нативное приложение обновляет это раз в секунду. В вебе `new Date()` берётся один раз за рендер, интервала нет.

Пока пользователь сидит на экране, секунды стоят. Любой клик по теме или вкладке прыгает значение. Для приложения с названием «таймер» это ломает основной экран.

**План**

- Завести `useNow(intervalMs)` / тик как в `useServiceTimer` (1 с) и передавать `now` в `buildServiceTimerView` и расчёт праздников.
- На размонтировании снимать интервал. Не пересчитывать SVG кольца, если не изменились сегменты – только текст центра и плашек.

### 1.3. `asValidServiceDates` пропускает `Invalid Date`, свои таймеры сохраняют `NaN-NaN-NaN`

**Приоритет** High

**Где** `web/src/storage/dates.ts` 10–12 и 36–48, `web/src/screens/CustomTimersScreen.tsx` 27–39 и 112–134, `web/src/utils/activeTimer.ts` 23–24 и 43–44

Веб-`parseStoredDate` всегда возвращает `Date`, без `isValid`. В приложении тот же смысл уже сделан правильно: `src/utils/storedDate.ts` 3–11 отдаёт `null`.

`asValidServiceDates` считает объект даты истиной. `Invalid Date` – объект, `differenceInCalendarDays` даёт `NaN`, сравнение `NaN < 0` ложно, функция возвращает «валидные» даты.

`CustomTimersScreen` берёт строки из `prompt` и делает `new Date(start + 'T12:00:00')`. Любой мусор проходит. `toIsoDate` собирает `"NaN-NaN-NaN"`. Фильтр в `parseStorage` (89–98) требует только строки, формат ISO не проверяет. Дальше `buildServiceTimerView` рисует «NaN», кольцо с `segmentCount === undefined` схлопывается в пустое.

Не-null утверждения в `resolveActiveTimer` ещё и врут типам: при отсутствии дат службы `startIso` будет `null`.

**План**

- Перейти на общий `src/utils/storedDate.ts` либо добавить `isValid` в веб-парсер.
- В `asValidServiceDates` отвергать `!isValid(enlistment) || !isValid(demobilization)`.
- Для своих таймеров проверять `YYYY-MM-DD` тем же `parseIsoDate`, что и для службы. Невалидный ввод – сообщение, не тихий `return`.
- Убрать `!` в `resolveActiveTimer`: если дат нет, не резолвить таймер.

### 1.4. Полная версия на iPhone часто не включается

**Приоритет** High

**Где** `web/src/app/mode.ts` 14–20, `web/src/App.tsx` 35, `web/index.html` 6–7

Полная версия = `standalone|fullscreen` **и** ширина ≤ 768 **и** coarse/touch. Плюс результат запоминается `useMemo(..., [])` на всю жизнь вкладки.

Пробелы:

- На iOS установленная PWA долго определялась через `navigator.standalone`. Этого поля нет нигде в `web/`.
- В `index.html` нет `apple-mobile-web-app-capable`, `apple-touch-icon`, `apple-mobile-web-app-status-bar-style`. На части iOS «На экран Домой» открывает вкладку Safari, не standalone – полная версия не включается.
- iPhone в ландшафте шире 768 CSS-пикселей (у Pro Max около 932). Установленная PWA в горизонтали становится простой: пропадают кнопки таймеров и настроек. Из‑за пустых зависимостей `useMemo` поворот уже после загрузки не лечит, но холодный старт в ландшафте ломает сразу.
- iPad почти всегда > 768, установленное приложение там всегда «простое».

**План**

- Считать установленным: `display-mode: standalone|fullscreen|minimal-ui` **или** `navigator.standalone === true`.
- Не требовать `max-width: 768` для уже установленной PWA. Узкий экран оставить только для баннера «добавить на экран».
- Подписаться на `matchMedia(...).addEventListener('change')`, не мемоизировать режим навсегда.
- Добавить Apple meta и иконку, `viewport-fit=cover`.

### 1.5. `beforeinstallprompt` глушится и теряется при смене вкладки

**Приоритет** High

**Где** `web/src/components/InstallPromo.tsx` 55–62 и 91–108, `web/src/App.tsx` 118–136

Слушатель висит внутри `InstallPromo`, а тот монтируется только на вкладке «Таймер». Обработчик всегда делает `event.preventDefault()`, то есть прячет системную плашку Chrome.

Если событие пришло, пока открыты «Праздники», слушателя нет – событие пропало. Если пользователь ушёл с таймера и вернулся, стейт `installEvent` обнулён, событие повторно не шлётся. Кнопка «Сохранить на экран» больше не появится, системный баннер тоже уже съеден.

На десктопе `preventDefault` срабатывает так же, а свой кнопки нет (`showInstallSection` требует телефон). Установить PWA из промо нельзя.

**План**

- Поднять слушатель на уровень `App` (или отдельный `useInstallPrompt`), хранить событие в состоянии, которое не умирает со вкладкой.
- Вызывать `preventDefault` только если собираетесь показать свою кнопку.
- На десктопе либо не перехватывать событие, либо показать ту же кнопку установки.

### 1.6. Нет Error Boundary – любой throw гасит всё приложение

**Приоритет** Medium

**Где** `web/src/main.tsx` 7–10, `web/src/screens/HolidaysScreen.tsx` 152–155 вместе с `web/src/storage/schema.ts` 118–120, `src/utils/holidayCalculations.ts` 152–155

`createRoot(...).render` без границы ошибок. В приложении `AppErrorBoundary` есть, в вебе нет.

Ближний реальный throw: `customHolidays` после парсера – любой массив, элементы не проверяются. `buildDisplayHolidays` делает `storage.customHolidays.filter((record) => !deletedSet.has(record.id))`. Элемент `null` → чтение `.id` → TypeError → белый экран. После 1.1 эта же отрава ещё и закрепляется записью в `localStorage`.

`holiday.date.toISOString()` в ключе списка (`HolidaysScreen.tsx`, 125) при `Invalid Date` бросает `RangeError`.

**План**

- Обёртка с сообщением «обновите страницу» вокруг `<App />`.
- В `parseStorage` нормализовать `customHolidays` и `overrides` поэлементно (id, name, month, day), `null` выкидывать.
- В ключе списка не звать `toISOString()`; достаточно `holiday.id` + год.

### 1.7. Нижняя панель на iPhone залезает под индикатор Home

**Приоритет** Medium

**Где** `web/src/components/BottomTabs.css` 1–14, `web/src/styles/layout.css` 65–68, `web/index.html` 6

`position: fixed; bottom: 0` без `env(safe-area-inset-bottom)`. Viewport без `viewport-fit=cover`. В установленной PWA на iPhone кнопки «Таймер / Праздники» частично под системной чертой, нажимать неудобно, контент `screen-main` недочитывает отступ.

**План**

- `viewport-fit=cover`.
- Панели и `padding-bottom` у `.screen-main` сложить с `env(safe-area-inset-*)`.
- То же для шапки (вырез).

### 1.8. Кнопка «Закрепить этот» работает наоборот и почти бесполезна

**Приоритет** Medium

**Где** `web/src/screens/TimerScreen.tsx` 83–94 и 179–188

Кнопка рендерится только при `timerUpcomingPreview === 'pinned'`. В режиме «ближайший», где закреплять как раз нужно, её нет. В режиме «закреплённый» она заново пишет тот же id, что уже на карточке.

Подпись карточки всегда «Ближайший праздник», даже для закреплённого.

**План**

- Показывать «Закрепить» в режиме `nearest`.
- В `pinned` – «Открепить» / сброс в `nearest`.
- Менять заголовок карточки по режиму. Если закреплённый праздник не найден – fallback на ближайший уже есть в `pickUpcomingHoliday`, это стоит показать явно.

### 1.9. После «Добавить свой» праздник кнопка отмены врёт «Отменить удаление»

**Приоритет** Medium

**Где** `web/src/screens/HolidaysScreen.tsx` 51–57, 68–92, 101–112

`addCustom` кладёт снимок, но `undoLabel` ставит в `null`. Текст кнопки: `undoLabel ? … : 'Отменить удаление'`. Добавление выглядит как удаление. На невалидный ММ-ДД – тихий `return`, без ошибки.

**План**

- Передавать в `saveHolidays` undo с понятной меткой («добавление», имя).
- Невалидную дату показывать текстом, как на экране дат.

### 1.10. Нет проверки, что дембель не раньше призыва, в уже сохранённых данных

**Приоритет** Medium

**Где** `web/src/storage/schema.ts` 137–139, `web/src/App.tsx` 39, `web/src/screens/TimerScreen.tsx` 55–57

`hasValidServiceDates` требует только «оба поля не null». Форма старта и дат это фильтрует, парсер – нет. Ручная правка или будущий импорт с перепутанными датами пропускает онбординг и показывает нулевой/ломаный прогресс (`totalDays = max(0, отрицательное)`).

**План**

- `hasValidServiceDates` = обе даты валидный ISO и `end >= start`.
- Иначе снова `StartScreen` / блок на экране дат.

### 1.11. `main.tsx` падает, если нет `#root`

**Приоритет** Low

**Где** `web/src/main.tsx` 7

`document.getElementById('root')!` без проверки. Для текущего `index.html` не стреляет; любой другой HTML без этого узла – сразу TypeError.

**План**

- Если узла нет – не рендерить, в консоль явную ошибку.

---

## 2. Производительность

### 2.1. Праздники на главной считаются дважды за кадр

**Приоритет** Medium

**Где** `web/src/screens/TimerScreen.tsx` 76–94, `web/src/utils/nearestHoliday.ts` 15–24

`buildDisplayHolidays` уже вызван для `holidaysInService`. Сразу после этого `nearestHolidayInService` строит диапазон и вызывает `buildDisplayHolidays` ещё раз с теми же аргументами. В полной версии результат первой сборки всё равно почти сразу выбрасывается в пользу `pickUpcomingHoliday`.

Пока тика нет, это дёшево. После 1.2 расчёт поедет каждую секунду.

**План**

- Один вызов `buildDisplayHolidays` на кадр.
- `nearestHolidayInService` удалить или сделать тонкой обёрткой над уже готовым массивом (`pickUpcomingHoliday('nearest', null, holidays)`).
- Список праздников мемоизировать по ISO дат + JSON holidays + календарному дню, не по `new Date()` каждый раз.

### 2.2. Вся оболочка ререндерится от любого `patch`

**Приоритет** Medium

**Где** `web/src/App.tsx` 28–191, `web/src/storage/useWebStorage.ts` 19–34

Один объект `storage` в корне. Смена темы, закрепление праздника, скрытие промо – новый объект, `MainApp` + активный экран + оверлеи заново. Кольцо пересчитывает 100 SVG-путей (`SegmentedCircularProgress.tsx`, 71–94), линейный таймер заново строит `Array.from({ length: segmentCount })` (`SegmentedLinearProgress.tsx`, 24).

Оверлеи темы/дат монтируются только когда открыты – это плюс. Минус: закрытый таймер всё равно живёт в том же дереве, что и провайдер.

**План**

- Резать контекстом: `storage` / `themeId` / `timerSettings` по отдельности, чтобы кольцо не зависело от имени.
- `React.memo` на кольцо и линейный бар.
- После появления тика обновлять каждую секунду только числа, не `d` сегментов, если `filledCount` не изменился (у кольца `useMemo` от сегментов это уже почти умеет).

### 2.3. Тяжёлая палитра тянется целиком, хотя в сетке 21 тема

**Приоритет** Low

**Где** `web/src/components/ColorThemePicker.tsx` 7 и 60–65, `src/theme/tokens.ts` 2–41, `src/theme/themes/index.ts` 66–72

Как и в нативном пикере, `VISIBLE_THEME_COUNT = 21`, но импорт `COLOR_THEMES` поднимает все 38 тем и `softenAppTheme`. Для веба лишние 17 палитр в бандле не выбираются.

`ThemeSwatchGrid` на каждый свачтч зовёт `useWebTheme()` – лишние подписки, не стоимость.

**План**

- Если веб сознательно без extra-палитр – импортировать только ядро.
- Иначе убрать срез 21 и показать все, раз они уже в бандле.
- Акцент рамки выбранного свачтча брать из `item.colors`, не из текущего провайдера.

### 2.4. Запись в `localStorage` на каждый чих, без сравнения

**Приоритет** Low

**Где** `web/src/storage/useWebStorage.ts` 22–28, `web/src/App.tsx` 197–201

Любой `patch` сериализует весь объект. На старте полной версии отдельный эффект ещё раз прогоняет `ensureFullStorageFields` и пишет даже если поля уже были.

Для объёма схемы это не больно, но на слабом Android лишние синхронные записи на главном потоке плюс к тику.

**План**

- Писать, если `serializeStorage(next) !== lastWritten`.
- `ensureFullStorageFields` делать в `readStorage`/парсере, не отдельным эффектом после paint.

### 2.5. Группировка праздников по годам в рендере

**Приоритет** Low

**Где** `web/src/screens/HolidaysScreen.tsx` 28–37 и 59–66

`useMemo` собирает список, затем каждый рендер заново наполняет `Map` по годам. Праздников мало, после тика на этом экране его нет.

**План**

- Собрать `byYear` в том же `useMemo`, что и `holidays`.

---

## 3. Архитектура и чистота кода

### 3.1. Форма дат скопирована дважды, парсеры дат разъехались с приложением

**Приоритет** Medium

**Где** `web/src/screens/StartScreen.tsx` 20–139, `web/src/screens/DatesScreen.tsx` 21–129, `web/src/storage/dates.ts` 10–12 vs `src/utils/storedDate.ts` 3–11

Старт и «Даты и имя» – почти один экран: два `input type="date"`, пресеты 365/547, имя, одни и те же ошибки. Старт поднимает дату через `new Date(iso + 'T12:00:00')`, даты – через `startOfDay(parseISO(iso))`. Для RU-часовых поясов обычно совпадает, но это два разных контракта.

Веб-`parseStoredDate` одноимённа нативной и ведёт себя иначе (`Date` vs `Date | null`).

`canSaveServiceDates` (`dates.ts`, 19–28) нигде не вызывается, type predicate узкий и неверный: сужает только `enlistment`.

**План**

- Один `ServiceDatesForm` для онбординга и оверлея.
- Один парсер ISO-даты на оба клиента.
- Удалить `canSaveServiceDates` или починить и использовать вместо дубля `asValidServiceDates`.

### 3.2. `ensureFullStorageFields` размазан по всем экранам

**Приоритет** Medium

**Где** `web/src/storage/fullStorage.ts` 6–23, `web/src/App.tsx` 41–52 и 197–201, `TimerScreen.tsx` 59, `HolidaysScreen.tsx` 24–26, `TimerSettingsScreen.tsx` 83–84, `CustomTimersScreen.tsx` 19, `activeTimer.ts` 15

Полный набор полей дописывается и в корне, и в каждом экране, и в резолвере таймера. Тип `WebStorage = core & Partial<extras>` заставляет везде ставить `!` (`timerSettings!`, `holidays!`).

Простая версия при этом уже может хранить extra-поля: парсер их читает, полная версия их дописала, простая не чистит. Это нормально для одного ключа, но инварианты размыты.

**План**

- После чтения сразу нормализовать. Для полной версии тип без `Partial`.
- Экранам отдавать уже полный объект, убрать повторные `ensure*` и non-null assertions.

### 3.3. Навигация – оверлеи в стейте, не история браузера

**Приоритет** Medium

**Где** `web/src/App.tsx` 21, 36–37, 141–189

Тема, даты, настройки, таймеры – `overlay` в React. Системная «Назад» на Android закрывает вкладку/PWA, а не экран. Обновление страницы сбрасывает оверлей. URL всегда `/`, диплинков нет.

`ScreenPageTabs` сделан и не подключён ни к одному экрану.

**План**

- Минимум: `pushState` / `popstate` на оверлеи, Escape закрывает.
- Либо лёгкий роутер (`/`, `/dates`, `/theme`, …) с тем же `ScreenHeader onBack`.
- Удалить или начать использовать `ScreenPageTabs`.

### 3.4. Веб импортирует жирный общий модуль праздников вместе с дневниковым хвостом

**Приоритет** Medium

**Где** `web/vite.config.ts` 36–45, `src/utils/holidayCalculations.ts` 1–17 и 183–308, `web/src/shims/eventGlyphs.ts`

Алиас `@` → весь `../src`. Сейчас импорты аккуратные (типы, timer, holidays, themes). Линтера «нельзя импортировать RN/Expo» нет: случайный `@/hooks/useHolidays` притащит `expo-crypto` и уронит сборку.

`holidayCalculations.ts` кроме нужных `buildDisplayHolidays` / `formatHolidayDate` / `isValidMonthDay` содержит темы писем дневника. Tree-shaking часть снимет, но файл остаётся точкой связности web ↔ diary.

`server.fs.allow: ['..']` нужен, чтобы Vite читал родительский `src`. Это сознательный долг монорепо.

**План**

- Вынести чистые `holidayCalculations` (без `LetterTheme`) в модуль без diary.
- ESLint `no-restricted-imports` на `react-native`, `expo*`, `@/screens`, `@/components` из `web/src`.
- Позже – пакет `packages/timer-core`, чтобы веб не видел дерево приложения.

### 3.5. Настройки таймера – неполный порт, в storage утекают нативные поля

**Приоритет** Medium

**Где** `web/src/storage/schema.ts` 31–40 и 103–107, `web/src/screens/TimerSettingsScreen.tsx` 12–38 и 94–118, `web/src/utils/serviceTimer.ts` 33, `web/src/components/timer/SegmentedLinearProgress.tsx` 18

Тип веб-настроек – `Pick` из семи ключей. Парсер делает `{ ...DEFAULT_TIMER_SETTINGS, ...parsed.timerSettings }` и подмешивает `backgroundImageUri`, `dotGridCellShape`, `milestonesLayout` и остальное. Это уезжает в `localStorage`.

В UI нет режима прогресса «проценты», хотя `ProgressBarMode` его содержит и натив его показывает. `percentDecimalPlaces` пишется в storage, в расчёте зашита двойка. Виды `frame` / `dotGrid` / `milestones` с мобильного JSON отрисуются как кольцо без выбранного чипа.

`TimerSettingsScreen.patch` закрыт на `settings` текущего рендера, не на функциональный апдейт. Два быстрых клипа по разным рядам теоретически затирают друг друга (см. 4-й пункт плана).

**План**

- Парсить только ключи из `Pick`, с белым списком enum.
- Либо честно портировать проценты и знаки после запятой, либо не хранить `percentDecimalPlaces`.
- Неизвестные `timerType` схлопывать в `circular`.
- `onSave` через `patch(prev => ({ ...prev.timerSettings, ...partial }))`.

### 3.6. Дублирование «ближайшего праздника» и мёртвые остатки Vite

**Приоритет** Low

**Где** `web/src/utils/nearestHoliday.ts` (весь файл), `web/src/utils/upcomingHoliday.ts` 8–14, `web/src/index.css`, `web/src/App.css`, `web/public/vite.svg`, `web/src/screens/CustomTimersScreen.tsx` 55, `web/src/screens/ThemeScreen.tsx` 13–14, `web/src/components/ScreenPageTabs.tsx`

`nearest()` в `upcomingHoliday.ts` и `nearestHolidayInService` делают одно и то же.

`index.css` / `App.css` – шаблон Vite, `main.tsx` их не импортирует. Конфликта нет только потому что файлы мёртвые: в шаблоне другие `body`/`button`. `vite.svg` в `public/` не используется (иконка – `icon.png`).

Пустой шаблон класса: `` chip${activeId === SERVICE_TIMER_ID ? '' : ''} ``. Кривой отступ в `ThemeScreen`. `setStorage` возвращается из хука и никем не берётся.

**План**

- Оставить один `pickUpcomingHoliday`.
- Удалить неподключённые css/svg, `ScreenPageTabs` если нет вкладок на странице, мёртвый экспорт `setStorage`.

### 3.7. Нет тестов на веб-схему и режим PWA

**Приоритет** Medium

**Где** `web/package.json` 6–10 (скрипта test нет), `web/src/storage/schema.ts`, `web/src/app/mode.ts`, `web/src/storage/dates.ts`

Нативные тесты прогресса (`src/utils/__tests__/timerCalculations.test.ts`) веб косвенно покрывают. Парсер storage, `isFullVersion`, `asValidServiceDates` + Invalid Date, `pickUpcomingHoliday` – без тестов. Именно они сейчас содержат High-баги.

**План**

- Vitest в `web/`: парсер (битый JSON, чужая версия, грязные holidays/timers), даты, `isFullVersion` с подменой `matchMedia`.
- Не мокать логику прогресса – её уже тестирует корень репозитория.

### 3.8. Инлайн-стили и копипаста chrome вместо токенов вёрстки

**Приоритет** Low

**Где** почти все экраны; `web/src/styles/layout.css` 1–8 vs `src/theme/layout.ts`

Числа шапки/отступов в CSS совпадают с `layout.ts` (20 / 56 / 4 / 12), но живут второй копией. Много `style={{ marginTop: 16 }}` вместо классов. Правило workspace про `ScreenHeader` / `ScreenPageTabs` в вебе в целом соблюдено, но `StartScreen` рисует заголовок `h2` внутри `screen-main` и не держит пустую строку `screenHeaderHeight`.

**План**

- Сгенерировать CSS-переменные из `layout.ts` или импортировать одно число.
- Стартовому экрану – тот же верхний ряд, что у остальных.

---

## 4. Безопасность и работа с данными

### 4.1. Единственная копия дат службы – вытесняемый `localStorage`, без persist и без экспорта

**Приоритет** High

**Где** `web/src/storage/useWebStorage.ts` 11–28, `web/README.md` («Синхронизации нет»), нет вызовов `navigator.storage.persist()` нигде в `web/src`

PWA на телефоне – как раз сценарий, где Chrome/Safari чистят данные сайта при нехватке места, если не запрошен persistent storage. Для пользователя это те же призыв и дембель, второй копии нет.

Тихие `catch` на `setItem` (приватный режим, квота) означают: UI «сохранил», диск нет. После перезапуска – онбординг.

Нет экспорта/импорта JSON, нет копирования в файл, нет синхронизации с приложением.

**План**

- После первого успешного сохранения звать `navigator.storage?.persist?.()`.
- Если `setItem` бросил – красный баннер «не удалось сохранить».
- Кнопка «Скачать данные» / «Загрузить» на экране дат. Формат – та же схема v1.
- Не обещать в README больше, чем есть: явно написать, что очистка браузера убивает счётчик.

### 4.2. Парсер принимает слишком много и кладёт это обратно на диск

**Приоритет** High

**Где** `web/src/storage/schema.ts` 89–122

| Поле | Что проверяется | Что проходит |
| --- | --- | --- |
| `customTimers[].startDate/endDate` | `typeof === 'string'` | `"NaN-NaN-NaN"`, `"yesterday"` |
| `timerSettings` | «это объект» | любой `timerType`, любой лишний ключ из `DEFAULT_TIMER_SETTINGS` |
| `holidays.deletedIds` | `Array.isArray` | числа, `null` |
| `holidays.overrides` | `typeof === 'object'` | массивы, `{ month: "x" }` |
| `holidays.customHolidays` | `Array.isArray` | `[null]`, объекты без полей |
| `partnerName` | строка | без потолка длины |
| `schemaVersion` | строго 1 | иначе полный сброс (1.1) |

Это и XSS-не проблема (React экранирует текст), и проблема целого: отравленный JSON → крэш (1.6) или запись мусора. Имя в `window.confirm(\`Удалить «${timer.name}»?\`)` (`CustomTimersScreen.tsx`, 143) при гигантской строке ещё и подвесит диалог.

**План**

- Белые списки enum: `timerType`, `progressBarMode`, `centerDisplay`, `statCardMode`, `timerUpcomingPreview`.
- Даты таймеров – тот же ISO-фильтр, что у службы.
- Holidays: как у `CustomTimerRecord`, плюс `isValidMonthDay`.
- `partnerName` / имена таймеров / праздников – truncate (`HOLIDAY_NAME_MAX_LENGTH` уже есть, на переименовании шаблона не используется, см. 4.4).
- Не класть в JSON ключи вне схемы.

### 4.3. Нет синхронизации вкладок – последняя запись побеждает

**Приоритет** Medium

**Где** `web/src/storage/useWebStorage.ts` 19–32

Слушателя `storage` нет. Две вкладки с одним origin правят независимо. Типичный зазор: в одной сменили дембель, в другой добавили праздник – победит тот, кто записал позже, вторая правка исчезает.

Для PWA (одна «вкладка») реже, для «простой версии» в Chrome – обычное дело.

**План**

- `window.addEventListener('storage', …)` и перечитывать ключ.
- Либо `BroadcastChannel`. Версию/updatedAt в объекте, чтобы не затирать более новое.

### 4.4. Валидация ввода дырявая и разная на одном экране

**Приоритет** Medium

**Где** `web/src/screens/HolidaysScreen.tsx` 205–227 и 230–257, `web/src/screens/CustomTimersScreen.tsx` 95–103 и 183–185, `web/src/screens/StartScreen.tsx` 115–122

- Свой праздник режется `HOLIDAY_NAME_MAX_LENGTH` (50). Переименование шаблона в `overrides` – нет (`HolidaysScreen.tsx`, 221–226).
- Добавление таймера без сообщения об ошибке, кнопка всегда активна.
- Имя на онбординге `maxLength={80}`, имя своего таймера из `prompt` – без потолка.
- Невалидный ММ-ДД в prompt просто закрывается.

Это не RCE, но портит данные и даёт возможность распухнуть JSON (квота → тихий fail из 4.1).

**План**

- Одинаковый max length на все имена.
- Формы вместо `prompt` с тем же `isValidMonthDay` / ISO и текстом ошибки.
- Disabled на «Добавить», пока даты невалидны – как `canSubmit` на старте.

### 4.5. PWA: иконка `any maskable`, жёсткий `theme-color`, агрессивный `autoUpdate`

**Приоритет** Medium

**Где** `web/vite.config.ts` 9–33, `web/index.html` 7, `web/src/theme/WebThemeProvider.tsx` 34–41, `web/dist/registerSW.js`

Одна иконка с `purpose: "any maskable"` – Android обрежет 512×512 без безопасного поля, на подложке будет обрезанная картинка. Магазины и Lighthouse это считают ошибкой манифеста.

`<meta name="theme-color" content="#FCF7DF">` не следует за тёмной темой. Провайдер красит `--bg-*`, строка статуса Safari/Chrome остаётся льняной.

`registerType: 'autoUpdate'` + инжект `/registerSW.js` без UI «есть новая версия». Новая сборка может перезагрузить страницу посреди ввода дат. `navigateFallback: '/index.html'` предполагает хостинг в корне; подкаталог GitHub Pages сломает и SW, и `start_url: '/'`.

**План**

- Две иконки: `any` и отдельная `maskable` с padding.
- Писать `theme-color` из `theme.colors.background.mid` вместе с CSS-переменными.
- `registerType: 'prompt'` или свой тост «Обновить».
- Если деплой не в корне – `base` Vite и относительный `start_url`.

### 4.6. Хардкод магазина и канала, пустые слоты ссылок

**Приоритет** Low

**Где** `web/src/constants/storeLinks.ts` 2–8, `src/constants/index.ts` 6–7, `web/src/components/InstallPromo.tsx` 25–42

Единственная живая ссылка – `https://t.me/girly_ddd`. Play / RuStore / APK пустые, кнопки скрыты. Тот же канал уже есть в корневом `TELEGRAM_CHANNEL_URL`. Два источника правды разъедутся.

Секретов, ключей API и токенов в `web/` нет. Это плюс.

**План**

- Импортировать URL канала из `@/constants`.
- Пустые слоты магазинов не держать в объекте, пока нет реальных ссылок – меньше шанс выложить заглушку.

### 4.7. XSS / CSP / заголовки

**Приоритет** Low

**Где** нет `innerHTML` / `dangerouslySetInnerHTML` в `web/src`; нет CSP в `index.html`

Имена и праздники идут как дети React – экранируются. CSP, `Referrer-Policy`, `X-Content-Type-Options` на статике не заданы: это зона хостинга, не бандла. Для GitHub Pages/Nginx имеет смысл выставить хотя бы `nosniff` и ограничить `connect-src 'self'`.

Dev-сервер с `fs.allow: ['..']` теоретически отдаёт файлы репозитория; Vite по умолчанию режет `.env` / `.git`. Для локалки приемлемо, в проде этого сервера нет.

**План**

- Не вводить `innerHTML`.
- На проде – CSP `default-src 'self'; img-src 'self' data:;` и запрет `unsafe-eval`.
- Не расширять `fs.allow` дальше родителя.

### 4.8. Персональные данные в открытом виде на общем устройстве

**Приоритет** Low

**Где** ключ `dmb-timer-web`, поля `partnerName`, `enlistmentDate`, `demobilizationDate`

Любой скрипт на origin и любой, кто взял телефон, читает имя и даты службы. Шифрования нет, пин-кода нет (в приложении дневник запирается отдельно, веб этого слоя не имеет). Для заявленной модели «данные остаются в этом браузере» это ожидаемо, но стоит написать на стартовом экране прямее: не только «на этом устройстве», а «любой, кто откроет этот браузер, их увидит».

**План**

- Короткая пометка на `StartScreen`.
- Не класть эти поля в query, логи и манифест.

---

## Сводка по приоритету

### High

1. Запись дефолта поверх битого/чужого schemaVersion `localStorage`.
2. Нет тика при отображении ч:м:с и ms-прогресса.
3. `Invalid Date` проходит валидацию своих таймеров.
4. Полная версия не видит iOS standalone и отваливается в ландшафте / на iPad.
5. `beforeinstallprompt` перехватывается и теряется со вкладкой.
6. Нет persist/экспорта – браузер может выкинуть единственную копию дат.
7. Слабый парсер extra-полей (holidays / timers / settings) закрепляет мусор на диске.

### Medium

8. Нет Error Boundary, `null` в `customHolidays` белит экран.
9. Home indicator перекрывает табы.
10. Кнопка закрепления праздника и undo добавления врут.
11. Сохранённые даты не проверяются на порядок.
12. Двойной `buildDisplayHolidays`, корневой ререндер всего дерева.
13. Дубль форм дат, размазанный `ensureFullStorageFields`, оверлеи без history.
14. Связка Vite `@` → весь `src/`, дневник внутри holiday-утилит.
15. В storage утекают нативные ключи настроек, проценты не портированы.
16. Нет тестов парсера и `isFullVersion`.
17. Гонка двух вкладок, дырявые maxLength/prompt.
18. PWA-иконка maskable+any, застывший theme-color, autoUpdate без спроса.

### Low

19. `#root!`, мёртвые `index.css`/`App.css`/`ScreenPageTabs`/`canSaveServiceDates`.
20. Бандл 38 тем при сетке 21, запись storage без diff.
21. Инлайн-стили vs `layout.ts`.
22. Дубль Telegram URL, нет CSP на хостинге, plaintext PII без дисклеймера.

Код не менялся. Имеет смысл чинить пачкой сначала 1.1 + 4.1 + 4.2 (данные), затем 1.2 (тик), затем 1.4 + 1.5 + 1.7 (PWA на телефоне).
