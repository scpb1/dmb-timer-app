# Технический аудит: модуль виджетов

Дата: 22 декабря 2026.  
Область: виджеты рабочего стола Android и вкладка «Виджеты» в Expo-приложении (SDK 51) — каталог, редактор, фон, постановка на стол, headless-отрисовка, SQLite-снимки, файлы `widget-background/`, нативный модуль `WidgetPin` и патчи `react-native-android-widget`.  
Код не менялся. Ниже только найденные проблемы, приоритет и план исправления.

Приоритеты:

- **High** — потеря оформления живой плитки, тихая перезапись JSON, краш экрана или виджета, гонка записи, заметный OOM.
- **Medium** — сбой у части людей, дыра в модели данных, дорогая или хрупкая конструкция, слабая защита путей к фото.
- **Low** — путаница, мёртвый код, редкий край, расхождение с комментарием.

---

## Как устроен модуль

Вкладка включена. Native-обновление плиток тоже включено флагом.

```
FEATURES.widgets === true
  src/constants/features.ts, 3–4
  index.ts, 19–22                         registerWidgetTaskHandler на Android
  src/navigation/MainTabNavigator.tsx, 123–125
  src/navigation/CustomTabBar.tsx, 26, 37, 53
```

```
Ещё нет — вкладка «Виджеты» в нижней панели
 └─ Tab.Screen Widgets
     └─ WidgetsStackNavigator
         ├─ TabErrorBoundary
         ├─ WidgetStudioProvider          JSON studio в SQLite
         └─ WidgetEditorSessionProvider   черновик только в RAM
             └─ Stack
                 ├─ WidgetsHome        WidgetsScreen
                 ├─ WidgetEditor       WidgetEditorScreen
                 └─ WidgetBackground   WidgetBackgroundScreen
```

Два разных дерева отрисовки. Общие — черновик (`WidgetDraft`), размеры, чернила, SVG-строители. React-вью **не** общие.

| Слой | Файлы | Роль |
| --- | --- | --- |
| Флаг и вход | `features.ts`, `index.ts`, `MainTabNavigator.tsx`, `CustomTabBar.tsx` | Вкладка + регистрация headless-хендлера |
| Навигация | `WidgetsStackNavigator.tsx`, `src/types/navigation.ts` 29–33 | Три экрана стека |
| Типы | `src/types/widgets.ts` | Каталог, провайдеры, `WidgetDraft`, `SavedWidget`, studio-blob |
| Studio | `useWidgetStudio.ts`, `widgetStudio.ts` | Каталог семьи, сохранённые карточки, `widget_studio_data` |
| Сессия редактора | `widgetEditorSession.tsx` | Неперсистентный черновик |
| Экземпляры на столе | `widgetInstanceStore.ts`, `widgetInstances.ts` | FIFO pending + freeze по `widgetId`, `widget_instance_data` |
| Pin | `widgetPin.ts`, `modules/widget-pin/**` | `requestPinAppWidget` |
| Headless | `widgetTaskHandler.tsx`, `timerWidget.tsx` | ADDED / UPDATE / RESIZED / DELETED |
| Native UI | `src/widgets/*` | `WidgetFace` + SVG/`TextWidget`/`ImageWidget` |
| In-app preview | `WidgetPreview.tsx`, `WidgetExample.tsx`, `WidgetLauncherGrid.tsx` | Каталог и редактор на RN-компонентах таймера |
| Фон | `widgetBackground.ts`, `widgetBackgroundCrop.ts`, `widgetCropName.ts` | JPEG в `documentDirectory/widget-background/` |
| Патчи native | `plugins/withAndroidWidgetNativeFixes.js` | ImageWidget `file://`, размер 0, date receiver |

Данные локальные. Отдельных таблиц SQLite нет: два JSON в `config`.

| Ключ | Файл | Содержимое |
| --- | --- | --- |
| `widget_studio_data` | `src/types/config.ts` 35 | Семья каталога, `savedWidgets`, leftover `pinned`, legacy appearance по семьям |
| `widget_instance_data` | `src/types/config.ts` 37 | Замороженные снимки по `widgetId` + очередь pending pin |

Чтение/запись приложения идут через `enqueueDatabaseOp`. Headless-процесс виджета ходит отдельными соединениями: `getConfigsReadOnly` / `setConfigIsolated` (`src/services/database/index.ts` 97–139) — **минуя очередь приложения**.

Поток постановки на стол:

```
Редактор «На рабочий стол»
  → pinWidget(draft)
      1. предкроп фона
      2. enqueuePendingPin + saveWidgetInstanceStore
      3. requestPinWidget (только Android)
  → лист лаунчера
  → WIDGET_ADDED (widgetTaskHandler)
      consumePendingPin (FIFO по имени провайдера)
      freezeWidgetInstance(widgetId)   // write-once
      crop JPEG + SVG → renderWidget
```

Живая плитка **не обновляет оформление** после freeze. Смена карточки в «Свои виджеты» и повторный pin создают новый `widgetId`. `settings.pinned` редактор больше не пишет — это fallback для старых JSON.

Что уже сделано аккуратно и без причины лучше не ломать:

- Битый JSON экземпляров не превращается в пустое хранилище: `parseWidgetInstanceStore` бросает `'widget-instance-store-corrupt'` (`widgetInstanceStore.ts` 50–52). Тест это закрепляет (`widgetShape.test.ts` 56–58).
- URI фона режется до `file://` и без `..` (`widgetDraft.ts` 289–301). Тест на `https://` и `../` есть (`widgetShape.test.ts` 61–68).
- Freeze неизменяем (`widgetInstanceStore.ts` 144–146): повторный ADDED не перетирает уже поставленную плитку чужим черновиком.
- Studio-записи сериализуются через `studioWriteChain` (`useWidgetStudio.ts` 71–77). Обновление всех плиток тоже в цепочке `refreshChain` (`timerWidget.tsx` 751–766).
- Кроп фона пишется атомарно через `.tmp` + `moveAsync` (`widgetBackgroundCrop.ts` 34–52).
- Провайдеры залочены по размеру, `resizeMode="none"` (`withAndroidWidgetNativeFixes.js` 208–247).
- `WidgetDateChangeReceiver` с `exported=false` (`withAndroidWidgetNativeFixes.js` 381–395).
- In-app preview и native виджеты делят контракт `WidgetDraft` / `WIDGET_SIZE_DP` / `widgetInk` / SVG-строители — это правильная граница, её стоит сохранить.

Дыры, которые ниже, в основном в **синхронизации двух JSON**, **FIFO pending без подтверждения лаунчера** и в том, что **каталог рисует полноценный экранный UI внутри клетки 150×150**.

---

## 1. Критические баги и потенциальные краши

### 1.1 Last-write-wins на `widget_instance_data`

**Приоритет: High**

`saveWidgetInstanceStore` — load-modify-write одного JSON. У studio есть `studioWriteChain`, у экземпляров **нет мьютекса**. Isolated-писатель виджета не стоит в `enqueueDatabaseOp`.

```45:58:src/utils/widgetInstances.ts
export async function saveWidgetInstanceStore(
  store: WidgetInstanceStore,
  options?: { isolated?: boolean },
): Promise<void> {
  const raw = serializeWidgetInstanceStore(store);
  if (options?.isolated) {
    await setConfigIsolated(CONFIG_KEYS.WIDGET_INSTANCE_DATA, raw);
    return;
  }
  try {
    await setConfig(CONFIG_KEYS.WIDGET_INSTANCE_DATA, raw);
  } catch {
    await setConfigIsolated(CONFIG_KEYS.WIDGET_INSTANCE_DATA, raw);
  }
}
```

`setConfigIsolated` открывает второе соединение и делает `INSERT OR REPLACE` (`database/index.ts` 129–139).

Конкурентные сценарии:

- два тапа «На рабочий стол»;
- pin в приложении vs `WIDGET_ADDED` freeze в процессе виджета;
- pin vs `WIDGET_DELETED`;
- `setConfig` приложения vs `setConfigIsolated` виджета.

Последний commit выигрывает. Пропадает pending или уже замороженный `widgetId`. Плитка на столе тогда рисуется дефолтом и **навсегда** его замораживает (см. 1.2).

**План:** очередь записи экземпляров по тому же принципу, что `studioWriteChain` / `enqueueDatabaseOp`. Isolated-путь должен читать-писать под одним ключом с retry при `SQLITE_BUSY`. Лучше один `mutateWidgetInstanceStore(fn)` с цепочкой, чем разрозненные load/save. Не писать store «как есть» из двух процессов без версии/CAS.

---

### 1.2 Retry `WIDGET_ADDED` как `WIDGET_UPDATE` замораживает дефолт

**Приоритет: High**

Pending снимается только при `widgetAction === 'WIDGET_ADDED'`. Хендлер при ошибке **всегда** повторяет как `'WIDGET_UPDATE'`.

```56:70:src/widgets/widgetTaskHandler.tsx
      try {
        props.renderWidget(await renderHomeWidget(props, props.widgetAction));
      } catch (error) {
        // ...
        try {
          props.renderWidget(await renderHomeWidget(props, 'WIDGET_UPDATE'));
```

```615:631:src/utils/timerWidget.tsx
  if (options.consumePending) {
    const consumed = consumePendingPin(store, options.widgetName);
    store = consumed.store;
    draft = consumed.draft;
  }
  if (!draft) {
    draft = draftForWidget(options.settings, options.widgetName);
  }
  // ...
  store = freezeWidgetInstance(store, options.widgetId, options.widgetName, draft);
  try {
    await saveWidgetInstanceStore(store, { isolated: options.isolatedWrite });
  } catch (error) {
    logger.error('Не удалось сохранить снимок виджета', error);
  }
```

Сценарий:

1. `WIDGET_ADDED` снимает pending в памяти, `saveWidgetInstanceStore` падает (лог, не rethrow — строки 627–631).
2. Рендер падает (кроп / OOM).
3. Retry `WIDGET_UPDATE` читает БД: инстанса нет, `consumePending=false`.
4. `draftForWidget` → `defaultDraft`, freeze **навсегда** кладёт дефолт.
5. `freezeWidgetInstance` неизменяем (`widgetInstanceStore.ts` 144–146) — поправить можно только сняв плитку.

Обратный край: consume сохранился, рендер упал — retry без consume как раз правильный. Сейчас оба пути смешаны.

**План:** pending снимать и freeze писать **атомарно до** тяжёлого рендера; при ошибке записи не потреблять pending повторно. Retry ADDED оставлять ADDED, либо передавать уже выбранный draft в retry. Не вызывать `freeze` с `defaultDraft`, пока не исчерпан pending этого провайдера. Тест: save падает → повтор не замораживает дефолт.

---

### 1.3 FIFO pending без TTL: отмена лаунчера ставит чужой черновик

**Приоритет: High**

`consumePendingPin` берёт **самую старую** запись с тем же `widgetName`. Поле `at` пишется и **нигде не используется**.

```122:126:src/utils/widgetInstanceStore.ts
export function consumePendingPin(
  store: WidgetInstanceStore,
  widgetName: string,
): { store: WidgetInstanceStore; draft: WidgetDraft | null } {
  const index = store.pending.findIndex((item) => item.widgetName === widgetName);
```

`requestPinAppWidget(..., null)` в Kotlin значит только «лист показан», не «пользователь подтвердил» (`WidgetPinModule.kt` 63). Отмена лаунчера pending не снимает. Сбой pin тоже оставляет очередь; алерт говорит «оформление уже сохранено» (`useWidgetStudio.ts` 243–246).

Дальше: pin кругового A (отмена) → pin кругового B → добавление из системного пикера виджетов → на плитку садится **черновик A**.

На iOS pending пишется **до** проверки платформы (`useWidgetStudio.ts` 223–228) и никогда не потребляется.

**План:** correlation id (случайный token) в pending и в extras pin-запроса, если лаунчер отдаёт `PendingIntent`. Пока его нет — один pending на провайдера (replace, не append), TTL 2–5 минут, чистить при `unsupported` / `unavailable` / уходе с экрана. Не enqueue на iOS. Тест на две постановки одного провайдера: побеждает последняя.

---

### 1.4 `pinWidget`: I/O вне try/catch, отказ — unhandled rejection

**Приоритет: High**

Предкроп, load и save стоят **до** `try`. Редактор вызывает pin без `.catch`.

```214:224:src/hooks/useWidgetStudio.ts
      if (draft.backgroundImageUri) {
        await resolveWidgetBackgroundImage({ /* ... */ });
      }
      const store = await loadWidgetInstanceStore();
      await saveWidgetInstanceStore(enqueuePendingPin(store, widgetName, draft));
```

```449:449:src/screens/widgets/WidgetEditorScreen.tsx
              onPress={() => void studio.pinWidget(draft)}
```

Битый `widget_instance_data` бросает `'widget-instance-store-corrupt'`. Ошибка БД тоже. Catch ниже ловит только `requestPinWidget` и показывает вводящее в заблуждение «нужна новая сборка».

**План:** обернуть весь `pinWidget` в try/catch. Разные тексты: corrupt JSON / нет FS / лаунчер / нет модуля. На кнопке disable + spinner, пока pin идёт. В редакторе `.catch` с тем же алертом, что в хуке.

---

### 1.5 Headless `WIDGET_DELETED` зовёт `refreshHomeWidgets()` без `initDatabase`

**Приоритет: High**

`deleteHomeWidgetInstance(id, true)` корректно ходит isolated, затем:

```744:748:src/utils/timerWidget.tsx
  try {
    await refreshHomeWidgets();
  } catch (error) {
    logger.error('Не удалось перерисовать виджеты после очистки кадров', error);
  }
```

`refreshHomeWidgetsNow` → `loadHomeWidgetContext()` **без** `readOnly` (`timerWidget.tsx` 773) → `getConfigs()` → `getDatabase()`. В процессе виджета это `'База данных не инициализирована'` (`database/index.ts` 181–184). Ловится, краша нет, но **остальные плитки после снятия одной не перерисовываются**. Комментарий у `setConfigIsolated` как раз запрещает держать `initDatabase` в widget task.

**План:** `refreshHomeWidgets({ readOnly: true })` / isolated-контекст для headless. Либо не рефрешить соседние плитки из DELETED: их оформление и так freeze. Sweep кропов оставить isolated.

---

### 1.6 Битый `widget_studio_data` тихо становится дефолтом и перезаписывается

**Приоритет: High**

```151:159:src/utils/widgetStudio.ts
  } catch {
    return {
      ...DEFAULT_WIDGET_STUDIO,
      timer: { ...DEFAULT_WIDGET_TIMER },
      holiday: { ...DEFAULT_WIDGET_HOLIDAY },
      stats: { ...DEFAULT_WIDGET_STATS },
      savedWidgets: [],
      pinned: {},
    };
  }
```

UI показывает пустой каталог «Свои виджеты». Следующий `setFamily` / `saveWidget` пишет дефолт поверх живого JSON. У instance store наоборот — throw. Поведение двух blob'ов расходится.

Оптимистичный persist кладёт новое значение в память **до** SQLite (`useWidgetStudio.ts` 98–103). Ошибка записи оставляет UI и диск в разных мирах до перезапуска с `localRevisionRef === 0`.

**План:** как у экземпляров — не подменять corrupt пустым объектом, показать ошибку, не вызывать `setConfig` из дефолта. Persist: откатывать `settingsRef` / `studioCache` при reject записи, либо не оптимистить до успеха.

---

### 1.7 Фото-превью может навсегда остаться под вуалью

**Приоритет: Medium** (визуальный «мёртвый» виджет, не JS-crash)

`WidgetChrome` с `precise` не показывает фото, пока `onReady`. `PositionedCoverImage` при `precise` рисует `null`, пока нет размера (`PositionedCoverImage.tsx` 52, 84). `useImageSizeState` при `width <= 0` **выходит, не ставя `failed`**:

```40:43:src/hooks/useImageSize.ts
        if (cancelled || width <= 0 || height <= 0) {
          return;
        }
```

Тогда `hold` остаётся true, `onLoad` не вызывается, `photoReady` false, непрозрачная вуаль (`WidgetPreview.tsx` 196–201) закрывает карточку навсегда.

**План:** в `useImageSizeState` нулевой размер = `failed: true`. В `WidgetChrome` таймаут / `onError` → `setPhotoReady(true)` и скрыть фото. Не держать вуаль, если `failed`.

---

### 1.8 Сессия редактора и экран фона расходятся по ключу

**Приоритет: Medium**

Редактор применяет сессию только при совпадении ключа:

```110:110:src/screens/widgets/WidgetEditorScreen.tsx
  const draft = session?.key === sessionKey ? session.draft : openedDraft;
```

Экран фона берёт любой текущий session:

```42:43:src/screens/widgets/WidgetBackgroundScreen.tsx
  const { session, patch } = useWidgetEditorSession();
  const draft = session?.draft ?? null;
```

`ensure` в `useEffect` после первого кадра (`WidgetEditorScreen.tsx` 103–108). Если в провайдере ещё жива предыдущая сессия, «Выбрать фото» / dim / focus патчат **чужой** черновик. При `draft == null` под шапкой пустое тело без ошибки (строки 149–270).

Двойной pick: `isPicking` ставится **после** пикера (`WidgetBackgroundScreen.tsx` 85–104). Два параллельных выбора сохраняют два JPEG, `patch` оставляет последний, лишний файл не удаляется.

**План:** передавать `sessionKey` в `WidgetBackground` через params и патчить только его. На фоне `isPicking` до `pickImageAssets`, early-return если уже picking. `ensure` синхронно при маунте редактора, не после paint.

---

### 1.9 Unhandled / NPE по краям native ImageWidget

**Приоритет: Low**

Патч ImageWidget:

```96:98:plugins/withAndroidWidgetNativeFixes.js
        int width = Math.max(1, dpToPx(props.getDouble("imageWidth")));
        int height = Math.max(1, dpToPx(props.getDouble("imageHeight")));
        Bitmap bitmapFromURL = getBitmapFromURL(props.getMap("image").getString("uri"), width, height);
```

`getMap("image")` без null-check. Сейчас `WidgetFace.tsx` 68–69 всегда передаёт URI в image-ветке, после `sanitizeWidgetBackgroundUri`. Падение возможно, если SVG/модель соберётся без `image`.

`getWidgetSizeInDp` после патча может вернуть 0 (`withAndroidWidgetNativeFixes.js` 40–46). Смягчено в `renderLockedHomeWidget` (`timerWidget.tsx` 644–646) и `fallbackWidget` (`widgetTaskHandler.tsx` 16).

**План:** `if (props.getMap("image") == null) return;` в патче. Не рендерить `ImageWidget` без URI — это уже почти так.

---

### 1.10 `saved-${Date.now()}` и `background-${Date.now()}`

**Приоритет: Low**

```149:152:src/hooks/useWidgetStudio.ts
      const id =
        savedId && settingsRef.current.savedWidgets.some((widget) => widget.id === savedId)
          ? savedId
          : `saved-${Date.now()}`;
```

```30:30:src/utils/widgetBackground.ts
  const destination = `${directory}background-${Date.now()}.jpg`;
```

Два сохранения / два pick в одну мс: дубликат React key на `WidgetsScreen` (строка 100) или гонка `copyAsync` в один путь.

**План:** `saved-${Date.now()}-${random}` или uuid. Для файла — тот же суффикс, что у crop tmp (`Date.now()` + random, `widgetBackgroundCrop.ts` 38).

---

## 2. Производительность

### 2.1 Каждая карточка каталога встраивает полноэкранный `ScreenBackground`

**Приоритет: High**

```185:186:src/components/widgets/WidgetPreview.tsx
      ) : (
        <ScreenBackground />
```

Без `themeMode` это `AppThemeBackground`: SVG на **window × screen** и слушатель клавиатуры на каждую карточку.

```91:121:src/components/common/ScreenBackground.tsx
function useGradientSize() {
  const window = useWindowDimensions();
  // ...
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      restore,
    );
```

На `WidgetsScreen` — 4 таймерные карточки плюс все «Свои», каждая клипуется до ~150×150, но градиент полноэкранный. Native-плитки правильно используют крошечный `buildWidgetCardBackgroundSvg(themeId, width, height)` (`WidgetFace.tsx` 57, `widgetFaceSvg.ts` 7–41).

Это главный источник лагов и риска OOM на слабых телефонах при длинном списке сохранённых.

**План:** в превью — тот же SVG карточки, что у native (`buildWidgetCardBackgroundSvg` + `SvgXml`), с размером `frame`. Не монтировать `ScreenBackground` внутри chrome. Каталог не должен подписываться на Keyboard.

---

### 2.2 Сетка дней в каталоге — ~365 RN-вью

**Приоритет: High**

In-app `TimerDotGridDisplay` мапит `metrics.total` ячеек (обычно 365 дней) в `DotGridCell` (`TimerDotGridProgressSection.tsx` 132–172, вызывается из `WidgetPreview.tsx` 290–307). Native путь собирает **одну** SVG-строку (`widgetGraphics.ts` 143–226).

Карточка `dotGrid` — самая тяжёлая в сетке 4 колонок.

**План:** для `catalogPreview` / `variant="widget"` рисовать SVG (`buildDotGridSvg` + `SvgXml`) или уменьшенную сетку. 365 `View` в превью каталога не держать.

---

### 2.3 Нет `React.memo`, сетка пересобирается целиком

**Приоритет: Medium**

В `src/components/widgets/*` и `src/screens/widgets/*` нет `memo`. `WidgetsScreen` на любой смене studio/upcoming/ширины заново создаёт деревья всех карточек (`WidgetsScreen.tsx` 77–137). `packItems` + `buildRowTops` бегут каждый рендер (`WidgetLauncherGrid.tsx` 106–110).

`WidgetExample` для темы ≠ `'app'` оборачивает превью в полный `ThemeProvider` (`WidgetExample.tsx` 87–95) — отдельный color-context на каждую сохранённую карточку с палитрой.

**План:** `memo(CatalogCard)`, `memo(WidgetPreview)`, мемоизировать `catalogGridItems` / `savedGridItems`. `packItems` — `useMemo` по `items`+`gridWidth`. Для цвета карточки достаточно токенов темы (`getColorTheme`), без вложенного `ThemeProvider`.

---

### 2.4 Тяжёлая работа в рендере и на JS-потоке виджета

**Приоритет: Medium**

- `TimerBody` считает `getCenterDisplayValues` даже для kind, которым это не нужно, и **ещё раз** для рамки (`WidgetPreview.tsx` 223–231 и 310–316).
- `WidgetHolidayDisplay.tsx` 36: `formatTimerUpcomingCountdown(item, new Date())` — новый `Date` на каждый рендер.
- `useWidgetPhotoBorderColor` на каждую фото-карточку: `manipulateAsync` + самописный base64 + `jpeg-js` (`widgetPhotoBorder.ts` 89–117, 124–145). `borderCache` безлимитный, `forgetWidgetPhotoBorderCache` (120–122) **нигде не вызывается**.
- `useImageSize` `sizeCache` (`useImageSize.ts` 9) тоже безлимитный и не в `registerMemoryCacheReset`.
- `cropCache` / `cropInflight` (`widgetBackgroundCrop.ts` 13–14) чистятся только в sweep, не при смене профиля БД (`useWidgetStudio.ts` 67–69 чистит лишь `studioCache`).
- `refreshHomeWidgetsNow` последовательно `getWidgetInfo` по **11** провайдерам (`timerWidget.tsx` 97–104, 775–790), даже если плиток нет. Плюс на каждую живую плитку — кроп JPEG и, если фото, семпл рамки.
- `WidgetDateChangeReceiver` на `DATE_CHANGED` / `TIME_SET` / `TIMEZONE_CHANGED` шлёт `APPWIDGET_UPDATE` всем провайдерам (`withAndroidWidgetNativeFixes.js` 270–301) — ночной шторм обновлений.
- `loadHomeWidgetContext` читает `WIDGET_INSTANCE_DATA` и **не парсит** (`timerWidget.tsx` 478 vs 493–526); инстансы грузятся снова в `renderLockedHomeWidget` (647). Лишний SQLite-read на каждый апдейт.
- Двойной `requestAnimationFrame` вуали (`WidgetPreview.tsx` 131–148): если размонтировать между кадрами, внутренний rAF не отменяется (`second === 0`).

**План:** рамку фото считать один раз при кропе и класть цвет в draft/instance. Кэши кропа/бордера/размера регистрировать в `registerMemoryCacheReset`, бордер — LRU. `refreshHomeWidgets` — только провайдеры с `ids.length > 0`, контекст с инстансами одним чтением. Date receiver — debounce. `getCenterDisplayValues` один раз. Вуаль: хранить оба id rAF.

---

### 2.5 Native SVG большого размера

**Приоритет: Low**

`buildCircularRingSvg` — по `<path>` на сегмент (`widgetGraphics.ts` 89–96). В проде дней/процентов 100 сегментов. Тесты собирают кольца на 365 (`widgetGraphics.test.ts`). Сетка native — 365 сердец в viewBox 250×110 (`widgetGraphics.ts` 194–218), кэш на 24 ключа.

**План:** кэш кольца как у сетки. Не тащить 365-сегментный путь в прод. Для сетки оставить SVG, не RN-клетки.

---

## 3. Архитектура и чистота кода

### 3.1 Два UI без единого «лица» плитки

**Приоритет: Medium**

| Слой | Chrome | Прогресс | Глифы |
| --- | --- | --- | --- |
| Каталог / редактор | `WidgetChrome` | RN-таймер | `EventGlyphBadge` |
| Native стол | `WidgetFace` | SVG-строки | `buildEventGlyphSvg` |
| Мёртвый JS-preview | `HomeWidgetPreview.Face` | `SvgXml` тех же строк | те же SVG |

Расхождение гарантировано. Высота полосы в каталоге **73** (`WIDGET_STRIP_PREVIEW_HEIGHT`, `widgetLayout.ts` 12; `timerDesignSize` в `TimerWidget.tsx` 42–43), на столе **40** (`WIDGET_SIZE_DP.strip`, `widgetDraft.ts` 73–77). Линейный/holiday strip масштабируется с 73dp design в 40dp ячейку.

`describeSegmentPath` скопирован в `widgetGraphics.ts` 27–56 и `SegmentedCircularProgress.tsx` 46–76. Цвет фото `#F2F0EC` дублируется в `WidgetHolidayDisplay` / `WidgetStatsDisplay` вместо `widgetInk`.

`HomeWidgetPreview.tsx` (435 строк) **нигде не импортируется**. Каталог всегда идёт через `WidgetExample` → `WidgetPreview`. Главный экран виджетов не показывает.

**План:** либо каталог на `homeWidgetElement` + уже написанный `HomeWidgetPreview`, либо оставить RN-превью, но выкинуть `ScreenBackground` и 365 клеток. Общий ink/layout оставить. `describeSegmentPath` — один модуль. Мёртвый `HomeWidgetPreview` удалить или включить.

---

### 3.2 God-модули

**Приоритет: Medium**

| Файл | Строк | Смешано |
| --- | --- | --- |
| `src/utils/timerWidget.tsx` | 802 | контекст БД, freeze, sweep кропов, Android update loop, сборка native props |
| `src/components/widgets/WidgetPreview.tsx` | 577 | chrome, timer/holiday/stats, placeholder |
| `src/screens/widgets/WidgetEditorScreen.tsx` | 561 | сессия, превью, все контролы, цвет, pin/save |
| `src/components/widgets/HomeWidgetPreview.tsx` | 435 | не используется |

`WidgetsScreen` сам пакует каталог, sample vs live upcoming, delete confirm, навигацию. `CatalogCard` локальный и без memo (182–245).

**План:** из `timerWidget.tsx` вынести `widgetHomeSync.ts` (refresh/delete/sweep) и оставить сборку props. `WidgetPreview` — тонкий switch + `WidgetChrome`. Контролы редактора — отдельные секции, bootstrap сессии — в `widgetEditorSession`.

---

### 3.3 Три места жизни черновика

**Приоритет: Medium**

Черновик живёт в `WidgetEditorSession` (RAM), `savedWidgets[]` (studio JSON) и `widgetInstanceStore` (freeze). `pinWidget` пишет только instances (`useWidgetStudio.ts` 206–256) без `saveWidget`. Уход из редактора без галочки теряет карточку в «Свои», хотя pending/плитка уже могут существовать.

URI фонов считаются в studio **и** instances (`widgetBackgroundUris` + `widgetInstanceUris`). Сессия — третий источник, который `dropUriIfUnused` **игнорирует** (`WidgetBackgroundScreen.tsx` 70–83).

`settings.pinned` в типах описан как «последняя постановка на стол» (`types/widgets.ts` 110–112), `pinWidget` его не обновляет. `draftForWidget` всё ещё читает leftover (`timerWidget.tsx` 136–151).

Семейные `timer` / `holiday` / `stats` в `WidgetStudioSettings` сериализуются и участвуют в URI-sweep, но редактор работает от `WidgetDraft`. `updateSettings` хука студии из экранов виджетов **не вызывается**.

**План:** pin = enqueue + опционально `saveWidget`. Либо явно «поставить без сохранения в свои». Sweep URI должен включать текущую сессию. `pinned` удалить после миграции или снова писать как fallback. Мёртвые family-appearance не таскать в новый JSON.

---

### 3.4 Мёртвый код

**Приоритет: Low**

| Что | Где | Заметка |
| --- | --- | --- |
| `HomeWidgetPreview` целиком | `HomeWidgetPreview.tsx` 1–435 | нет импортеров |
| `useWidgetBackgroundImage` | `widgetBackgroundCrop.ts` 209–244 | только определение |
| `forgetWidgetPhotoBorderCache` | `widgetPhotoBorder.ts` 120–122 | никогда не вызывается |
| `clearWidgetBackgrounds` | `widgetBackground.ts` 62–68 | полный сброс идёт через `deleteUserMediaDirectories` |
| `EditorPreviewSlot` вокруг живого превью | только placeholder, `WidgetEditorScreen.tsx` 64–73, 239–241 | живой путь — `WidgetExample` |
| `centerDisplay` у `WidgetStatsDisplay` | интерфейс 24, **не деструктурируется** 103–111 | `WidgetPreview.tsx` 475 всё ещё передаёт |
| `_viewport` в `layoutSizeToStatsLayout` | `StatsWidget.tsx` 275–284 | callers передают размер ячейки (`timerWidget.tsx` 437, 568), он выбрасывается — resized плитка не меняет wide/tall |
| `_themeId` в `buildCircularRingSvg` | `widgetGraphics.ts` 72 | не используется |
| `previewSize`, `flexibleDotGrid` | `types/widgets.ts` 103, 107; парсятся в `widgetStudio.ts` 142, 146 | UI не пишет; `catalogHasFlexibleSizes('dotGrid')` всегда true (`widgetDraft.ts` 172–174, 188–190) |
| Legacy имя `TimerWidget` | `widgetDraft.ts` 223–224 | fallback `settings.timer.kind` |

**План:** удалить неиспользуемое после решения по `HomeWidgetPreview`. `layoutSizeToStatsLayout` либо смотрит viewport, либо не принимает его.

---

### 3.5 Дубли allowlist pin и хрупкий prebuild-патч

**Приоритет: Low**

Три копии списка провайдеров/размеров:

- `src/utils/widgetPin.ts` + `isHomeWidgetName`
- `modules/widget-pin/src/requestPinWidget.ts` (приложение его не импортирует, живой путь — `src/utils/widgetPin.ts`)
- `WidgetPinModule.kt` 11–30

Плюс четвёртая в `WidgetDateChangeReceiver` (`withAndroidWidgetNativeFixes.js` 271–283).

`plugins/withAndroidWidgetNativeFixes.js` патчит `node_modules/react-native-android-widget` строковой заменой. Смена версии библиотеки ломает prebuild (`throw`, если needle не найден — строки 317–350).

**План:** один allowlist, генерировать Kotlin/JS из него. JS-обёртка модуля — реэкспорт `src/utils/widgetPin.ts`. Патчи — `patch-package` или fork с явным тестом «маркер есть после prebuild».

---

### 3.6 `WidgetCanvas` + квадратный wrap в `TimerWidget`

**Приоритет: Low**

`renderLockedHomeWidget` всегда оборачивает в `WidgetCanvas` (`timerWidget.tsx` 658–666). `TimerWidget` для circular/frame/small-dotGrid ещё раз центрирует квадрат `exactSize` (`TimerWidget.tsx` 51–77). Holiday/stats/linear внутренний wrap пропускают. После `lockedDrawSize` circular уже квадрат — второй wrap лишний.

**План:** letterbox только в `WidgetCanvas`. `WidgetFace exactSize` убрать или оставить для не-canvas пути, которого нет.

---

### 3.7 Комментарий `FEATURES.widgets` врёт

**Приоритет: Low**

```3:4:src/constants/features.ts
  /** Обновление виджета Android. Читает базу отдельным соединением только для чтения. */
  widgets: true,
```

На `WIDGET_ADDED` / `WIDGET_DELETED` идут записи через `setConfigIsolated`.

**План:** поправить комментарий: read-only на UPDATE, isolated write на ADDED/DELETED.

---

### 3.8 Пробелы в тестах

**Приоритет: Medium** как дыра в страховке

Есть: parse studio, shape, freeze/pending чужого провайдера, sanitizer `https`/`..`, graphics, layout, photo border pick, crop name.

Нет: гонка instance store, FIFO двух pin одного провайдера, retry ADDED→UPDATE, URI `%2e%2e` / чужой абсолютный путь, `pinWidget` на iOS, sweep кропов между профилями БД, экранные гонки сессии.

Тесты instance store лежат в `widgetShape.test.ts` 25–58 — чужой файл.

**План:** `widgetInstanceStore.test.ts` с гонкой (хотя бы на чистых mutate), TTL/replace pending, отказ freeze при default после сорвавшегося ADDED. Sanitizer — encoded `..` и path вне `documentDirectory`.

---

## 4. Безопасность и работа с данными

Секретов, ключей API и паролей в модуле нет. `sha256` в `widgetCropName.ts` — имя файла, не credential. SQLite: ключи из `CONFIG_KEYS`, значения биндятся параметрами (`database/index.ts` 136, 200). AsyncStorage не используется.

### 4.1 Санитайзер URI — подстрока, не префикс каталога

**Приоритет: Medium**

```289:301:src/utils/widgetDraft.ts
export function sanitizeWidgetBackgroundUri(value: unknown): string | null {
  if (typeof value !== 'string' || !value) {
    return null;
  }
  const normalized = value.startsWith('/') ? `file://${value}` : value;
  if (!normalized.startsWith('file://')) {
    return null;
  }
  if (normalized.includes('..')) {
    return null;
  }
  return normalized.includes('/widget-background/') ? normalized : null;
}
```

| Вход | Результат |
| --- | --- |
| `https://…`, `content://…` | Отвергнут |
| `file://…/widget-background/../x.jpg` | Отвергнут (`..`) |
| `file://…/widget-background/%2e%2e/x` | **Принят** (нет decode) |
| `file:///sdcard/widget-background/evil.jpg` | **Принят** (substring, не prefix `documentDirectory`) |
| `file://widget-background/foo` | **Принят** |

Удаление строже — prefix `getBackgroundDirectory()` (`widgetBackground.ts` 53–57). Native decode — нет:

```129:137:plugins/withAndroidWidgetNativeFixes.js
        if (src != null && src.startsWith("file://")) {
            String path = src.replaceFirst("file://", "");
            // ...
            return BitmapFactory.decodeFile(path, opts);
        }
```

Любой URI, прошедший санитайзер, декодируется с **произвольного** пути FS, доступного приложению. Обычный поток идёт через `persistWidgetBackground`, но studio JSON на запись **не** пере-парсится (`serializeWidgetStudioSettings` = голый `JSON.stringify`, `widgetStudio.ts` 163–165). Подмена строки в бэкапе/строке `config` достаточна.

`persistWidgetBackground` не проверяет `sourceUri` (`widgetBackground.ts` 22–50): галерейный `content://` ожидаем, любой читаемый `file://` скопируется внутрь.

**План:** после decode URI требовать `normalized.startsWith(getBackgroundDirectory())`. Reject `%2e`, `//`, `file://widget-background`. `parseWidgetDraft` / persist studio прогонять sanitizer и на запись. `persistWidgetBackground` — только `content://` и уже санитизированные пути приложения. Тест на encoded `..` и `/sdcard/widget-background/`.

---

### 4.2 Общая папка фото у main и sandbox

**Приоритет: Medium**

Дневник и трекеры делят sandbox-папки (`mediaDirectories.ts` 2–8). Фоны виджетов — **одна** `widget-background/` (строка 10). JSON студии/инстансов сидят в разных файлах БД (`zhdi.db` / `zhdi-sandbox.db`, `profile.ts` 6–10), файлы — нет.

`sweepHomeWidgetCrops` держит кропы **активного** профиля (`timerWidget.tsx` 705–733). Sweep в песочнице удаляет crop-файлы, которые ещё нужны плиткам основной базы. Оригиналы `background-*.jpg` sweep не трогает (только `crop/`), плитки потом перекропают, если оригинал жив. Если оригинал уже убрали как «не используется в sandbox» — фото на столе пропадает.

`cropCache` при смене профиля не сбрасывается (`memoryCaches.ts` 10–13 vs `widgetBackgroundCrop.ts` 317–319).

**План:** `widget-background-sandbox/` по аналогии с дневником. Sweep только своего каталога. Кэши кропа/бордера — в `registerMemoryCacheReset`.

---

### 4.3 Сироты JPEG и `.tmp`

**Приоритет: Medium**

1. Замена фото у уже сохранённой карточки: `dropUriIfUnused(previous)` видит старый URI ещё в `savedWidgets` и не удаляет. После Save карточка смотрит на новый файл, старый JPEG остаётся навсегда (`WidgetBackgroundScreen.tsx` 70–83, 105–113).
2. Выбор фото и выход из редактора без сохранения: `background-*.jpg` нет ни в studio, ни в instances. Сессия при `ensure` с другим ключом просто заменяется (`widgetEditorSession.tsx` 23–25), rollback файлов нет.
3. `manipulateAsync` в `persistWidgetBackground` (32–46) и кропе (106, 118–132) оставляет temp в кэше Expo, их никто не `deleteAsync`.
4. Crop `.tmp` sweep **пропускает** (`widgetBackgroundCrop.ts` 306–308) — оборванный кроп копится.
5. `clearWidgetBackgrounds` мёртв; полного GC оригиналов нет, только кропов.

**План:** refcount URI = saved + instances + pending + **текущая сессия**. Смена фото у сохранённого: удалять previous после успешного persist studio. Unmount редактора без save — `dropUriIfUnused`. Sweep `.tmp` старше N минут. После `manipulateAsync` удалять `probe.uri` / `cropped.uri`, если это не destination.

---

### 4.4 Валидация черновика только на чтении

**Приоритет: Low**

`parseWidgetDraft` не вызывается в `pinWidget` / `saveWidget`. Сессия кладётся as-is. Лишние поля `SavedWidget` (`id`, `name`, `savedAt`) уезжают в instance JSON (`WidgetEditorScreen.tsx` 107, `useWidgetStudio.ts` 224) и отбрасываются при следующем parse.

`pinnedHolidayId` / `widgetUpcomingPinnedRef` — любая строка (`widgetDraft.ts` 334–335). Пустой `event:` тихо не матчится, плитка падает на «ближайший».

`SavedWidget.id` — любая непустая строка (`widgetDraft.ts` 354–355).

Dim в UI max 80 (`WidgetBackgroundScreen.tsx` 257), в JSON после parse может быть 100.

**План:** `parseWidgetDraft(draft)` перед save/pin. Freeze класть канонический `WidgetDraft` без extra fields. Ref праздника — charset/length.

---

### 4.5 Нет замка на оформление

**Приоритет: Low** (модель продукта)

В отличие от личного дневника, виджеты не закрыты PIN/биометрией. На столе Android плитка видна без разблокировки приложения — это нормально для виджета. JSON в `config` рядом с датами службы и именами. Риск: бэкап/debug-доступ к `zhdi.db` и к `widget-background/` (фото, которые пользователь поставил на плитку). Отдельного шифрования нет — как у остального `config`.

Не баг, но граница: фото виджета не в sandbox-изоляции и не в diary-lock.

---

## Сводка по приоритету

### High

| # | Проблема | Где |
| --- | --- | --- |
| 1.1 | Гонка записи instance JSON | `widgetInstances.ts` 45–58, `database/index.ts` 129–139 |
| 1.2 | Retry ADDED→UPDATE замораживает дефолт | `widgetTaskHandler.tsx` 56–70, `timerWidget.tsx` 615–631 |
| 1.3 | FIFO pending без TTL / без confirm лаунчера | `widgetInstanceStore.ts` 111–136, `WidgetPinModule.kt` 63 |
| 1.4 | `pinWidget` I/O без catch | `useWidgetStudio.ts` 214–253, `WidgetEditorScreen.tsx` 449 |
| 1.5 | DELETED → `refreshHomeWidgets` без initDatabase | `timerWidget.tsx` 736–773 |
| 1.6 | Corrupt studio → пустой дефолт → перезапись | `widgetStudio.ts` 151–159, `useWidgetStudio.ts` 98–106 |
| 2.1 | Полноэкранный `ScreenBackground` в каждой карточке | `WidgetPreview.tsx` 185–186, `ScreenBackground.tsx` 91–142 |
| 2.2 | 365 RN-клеток сетки в каталоге | `WidgetPreview.tsx` 290–307 |

### Medium

| # | Проблема | Где |
| --- | --- | --- |
| 1.7 | Вуаль фото не снимается | `WidgetPreview.tsx` 121–201, `useImageSize.ts` 40–43 |
| 1.8 | Фон патчит чужую сессию; double-pick | `WidgetBackgroundScreen.tsx` 42–43, 85–104 |
| 2.3–2.4 | Нет memo, jpeg-js, безлимитные кэши, 11× getWidgetInfo | см. §2 |
| 3.1–3.3 | Два UI, god-файлы, три жизни черновика | см. §3 |
| 3.8 | Нет тестов гонок/FIFO/retry | `widgetShape.test.ts` 25–58 |
| 4.1 | Санитайзер URI по substring | `widgetDraft.ts` 289–301 |
| 4.2 | Общий каталог фото main/sandbox | `mediaDirectories.ts` 10, `timerWidget.tsx` 705–733 |
| 4.3 | Сироты JPEG / `.tmp` | `widgetBackground.ts` 30–50, `widgetBackgroundCrop.ts` 306–308 |

### Low

Unhandled ImageWidget NPE; коллизии `Date.now()`; iOS pending; лишний read instance blob; мёртвый `HomeWidgetPreview` и поля studio; тройной allowlist pin; хрупкий config plugin; `FEATURES.widgets` комментарий; валидация только на чтении; letterbox дважды.

---

## Рекомендуемый порядок работ

1. **Запись экземпляров.** Одна очередь mutate + не freeze'ить default после сорвавшегося ADDED. Самое опасное для «поставила виджет — чужое оформление».
2. **Pending.** Replace+TTL, не писать на iOS, не врать «уже сохранено» при отмене лаунчера.
3. **Каталог.** Убрать `ScreenBackground` из chrome, сетку дней — SVG. Это единственное, что пользователь видит как «вкладка тормозит».
4. **Санитайзер и профили.** Prefix `documentDirectory`, sandbox-папка, GC JPEG.
5. **Чистка.** Удалить `HomeWidgetPreview` или включить его; разрезать `timerWidget.tsx`; дописать тесты instance store.

Не трогать без нужды: контракт `WidgetDraft`, `WIDGET_SIZE_DP`, freeze write-once, атомарный кроп, залоченные размеры провайдеров, `WidgetDateChangeReceiver` с `exported=false`.
