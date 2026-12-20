# Технический аудит модуля виджетов Android

Дата: 20 декабря 2026. Область: модуль домашних виджетов Android в `dmb-timer-app`. Код приложения не менялся. Проверялись исходники JS/TS, конфиг Expo SDK 51, локальный модуль `widget-pin`, плагин `withAndroidWidgetNativeFixes`, нативный код `react-native-android-widget` 0.13.2 и текущие unit-тесты.

Приоритеты: **High** — неверное поведение на рабочем столе, краш, потеря оформления или сломанный основной сценарий. **Medium** — заметный сбой у части устройств либо хрупкая конструкция. **Low** — мёртвый код, путаница, редкий край.

---

## Как устроен модуль

Приложение на Expo SDK 51 / React Native 0.74.5. Виджеты рисуются библиотекой `react-native-android-widget`: JS собирает дерево `FlexWidget` / `ImageWidget` / `SvgWidget` / `TextWidget`, натив превращает его в `RemoteViews`.

| Слой | Файлы | Роль |
| --- | --- | --- |
| Регистрация | `index.ts` 19–23, `app.json` 93–204 | Headless-обработчик и 9 провайдеров |
| Нативные правки | `plugins/withAndroidWidgetNativeFixes.js` | Патч размера, null-bitmap, XML ячеек |
| Постановка на стол | `modules/widget-pin/*`, `src/utils/widgetPin.ts` | `requestPinAppWidget` |
| Задача обновления | `src/widgets/widgetTaskHandler.tsx` | `WIDGET_ADDED` / `UPDATE` / `RESIZED` |
| Сборка модели | `src/utils/timerWidget.tsx` | Чтение SQLite, черновик, кадр фото, SVG |
| Отрисовка стола | `src/widgets/TimerWidget.tsx`, `HolidayWidget.tsx`, `StatsWidget.tsx`, `WidgetFace.tsx` | Нативное дерево виджета |
| Студия в приложении | `src/screens/widgets/*`, `src/hooks/useWidgetStudio.ts` | Каталог, редактор, фон, сохранение, pin |
| Превью | `src/components/widgets/WidgetPreview.tsx`, `HomeWidgetPreview.tsx` | Тот же нативный preview либо JS-запасной вид |
| Данные | `widget_studio_data` в SQLite, файлы `widget-background/` | Черновики, `savedWidgets`, карта `pinned` |

Поток данных

1. Редактор держит черновик только в сессии (`widgetEditorSession.tsx`). В базу он попадает по «Сохранить» или «На рабочий стол».
2. `pinWidget` пишет `settings.pinned[имяПровайдера] = черновик` и просит лаунчер поставить виджет.
3. Любая запись студии через `persist` ставит `scheduleHomeWidgetRefresh` (450 мс) и перерисовывает **все** домашние виджеты.
4. Headless-задача читает базу отдельным read-only соединением, берёт черновик через `draftForWidget`, кадрирует фото и вызывает `renderWidget`.
5. Живые цифры таймера дополнительно пушатся из `useServiceTimer` → `updateTimerWidgets` → `refreshHomeWidgets`. Смена темы приложения тоже вызывает `refreshHomeWidgets`.

Провайдеры в `app.json`: `TimerCircular`, `TimerFrame`, `TimerLinear`, `TimerDotGrid`, `HolidayWidget`, `HolidayWidgetStrip`, `StatsWidget`, `StatsWidgetTall`, `StatsSoloWidget`. У большинства `resizeMode: "none"` и совпадающие min/max. У `TimerDotGrid` — `horizontal|vertical`.

Что уже сделано аккуратно

- Битый JSON студии не роняет разбор: `parseWidgetStudioSettings` возвращает значения по умолчанию (`src/utils/widgetStudio.ts` 120–161).
- URI фона, dim и focus проходят clamp/whitelist на чтении (`widgetDraft.ts` 267–316, `widgetStudio.ts` 34–77).
- Headless-чтение базы идёт отдельным `query_only` соединением (`database/index.ts` 89–118, `timerWidget.tsx` 539–551).
- Патч `ImageWidget` не ставит drawable при `null` bitmap (`ImageWidget.java` 31–34 после postinstall).
- Патч `RNWidgetUtil` подставляет minWidth/minHeight, если options ещё нули (`RNWidgetUtil.java` 47–65).
- Круг, рамка и квадратная сетка рисуют квадрат `min(width, height)` внутри ячейки (`TimerWidget.tsx` 50–73).

Ниже только проблемы.

---

## 5. Ошибки, которые видны на устройстве

Эти три пункта — главные. Остальные категории объясняют, почему они возникают и что ещё сломается рядом.

### 5.1 Фото на рабочем столе не кадрируется, а целиком уменьшается под плитку

**Приоритет: High**

**Что видно.** В редакторе и на экране фона кадр `cover`: лишнее обрезается, точка фокуса двигает снимок. После постановки на стол в плитку попадает весь кадр, сжатый под размер виджета.

**Почему так.** Нативный `ImageWidget` не умеет `cover`. Он всегда растягивает **весь** файл в прямоугольник `imageWidth` × `imageHeight`:

```46:50:node_modules/react-native-android-widget/android/src/main/java/com/reactnativeandroidwidget/builder/widget/ImageWidget.java
    private Bitmap getBitmapFromURL(String src, int width, int height) {
        try {
            Bitmap bitmap = ResourceUtils.getBitmap(appContext, src);
            return Bitmap.createScaledBitmap(bitmap, width, height, true);
        } catch (IOException e) {
```

Комментарий в коде это прямо фиксирует: «Cover-кадр фона: ImageWidget сам растягивает весь файл, без обрезки» (`src/utils/timerWidget.tsx` 424). Обрезка должна произойти **до** передачи URI. В приложении превью вызывает `useWidgetBackgroundImage` (`WidgetPreview.tsx` 108–114). На столе обрезка идёт в headless-задаче.

Дальше путь расходится и ломается в нескольких местах.

1. **Большинство виджетов на столе режут фон через `Image.getSize`.**  
   `buildNamedHomeWidget` для линейки и статистики зовёт `cropCoverWidgetBackground`, для круга, рамки, сетки и события — `croppedUri` → `resolveWidgetBackgroundImage` (`timerWidget.tsx` 603–606, 414–421).  
   `resolveWidgetBackgroundImage` берёт размер через `Image.getSize` (`widgetBackgroundCrop.ts` 47–50, 73). В headless-контексте виджета `Image.getSize` часто отвергает промис. Тогда срабатывает fallback **без кадрирования**:

```115:128:src/utils/widgetBackgroundCrop.ts
  } catch (error) {
    logger.error('Не удалось кадрировать фон виджета', error);
    try {
      const pixelRatio = Math.min(3, Math.max(1, PixelRatio.get()));
      const resized = await manipulateAsync(
        uri,
        [{ resize: { width: Math.max(1, Math.round(imageDp.width * pixelRatio)) } }],
        { compress: 0.85, format: SaveFormat.JPEG },
      );
      return resized.uri;
    } catch (resizeError) {
      logger.error('Не удалось уменьшить фон виджета', resizeError);
      return uri;
    }
  }
```

   Fallback сохраняет исходные пропорции фото. `ImageWidget` затем вписывает этот файл в плитку. На экране это выглядит как «фото уменьшили, чтобы поместилось».

2. **Даже успешный `resolveWidgetBackgroundImage` режет только ширину.** После `crop` стоит `{ resize: { width: container.width } }` без высоты (`widgetBackgroundCrop.ts` 93–95). `cropCoverWidgetBackground` задаёт и ширину, и высоту (`timerWidget.tsx` 464–466). Два пути дают разный файл.

3. **`Image.getSize` не учитывает EXIF-поворот.** Размер «как в файле» и фактический bitmap после `manipulateAsync` могут разъехаться. Кадр считается по одним числам, режется другой bitmap. `cropCoverWidgetBackground` сначала прогоняет файл через `manipulateAsync(..., [])` и берёт уже ориентированный размер (`timerWidget.tsx` 438–441) — этот путь надёжнее.

4. **Превью в приложении маскирует баг.** Пока кроп не готов, хук сразу отдаёт исходный URI (`widgetBackgroundCrop.ts` 139–144). JS-запасной вид рисует `resizeMode="cover"` (`HomeWidgetPreview.tsx` 109). На Android-превью после кропа картинка уже совпадает с плиткой, поэтому в студии всё выглядит правильно.

5. **`WidgetFace` отдаёт в `ImageWidget` размер плитки, а view стоит `match_parent`.** Если лаунчер выдал ячейку другого соотношения сторон, `ImageView` со стандартным `FIT_CENTER` ещё раз вписывает уже готовый bitmap. Обрезки по-прежнему нет (`WidgetFace.tsx` 26–48, в `ImageWidget.java` нет `setScaleType`).

6. **Исходник копируется без уменьшения.** `persistWidgetBackground` кладёт файл как есть (`widgetBackground.ts` 15–26). Большое фото целиком декодируется в `BitmapFactory.decodeFile` (`ResourceUtils.java` 43–44) уже внутри процесса виджета.

**План исправления**

1. Сделать один путь кадра для превью и стола: только `manipulateAsync`, без `Image.getSize`. Брать размер из результата `manipulateAsync`, как в `cropCoverWidgetBackground`.
2. После `crop` всегда `resize: { width, height }` под контейнер cover, не только width.
3. Убрать fallback «просто уменьшить ширину». Если кадр не собрался, не отдавать исходный URI на стол: либо повторить кроп, либо показать обычную заливку без фото.
4. Кадрировать и сохранять файл в момент pin / первого `WIDGET_ADDED`, ключ — `widgetId` + размер плитки. Headless-задача только читает готовый JPEG.
5. В `persistWidgetBackground` ограничить длинную сторону (например 1600 px) и привести к JPEG, с учётом EXIF.
6. Патчем `ImageWidget` выставить `ImageView.ScaleType.CENTER_CROP` как страховку, если файл всё же пришёл с чужими пропорциями.
7. Покрыть тестом: портрет 3:4 на плитке 110×110 и 250×40 даёт файл с пропорциями плитки, а не исходника.

---

### 5.2 Правка виджета в приложении меняет уже стоящий на столе экземпляр

**Приоритет: High**

**Что видно.** Виджет уже на рабочем столе. Пользователь меняет оформление в приложении — стол перерисовывается. Нужно обратное: экземпляр на столе остаётся таким, каким его поставили. Живые цифры таймера при этом могут обновляться.

**Почему так.** Снимок оформления хранится не на экземпляр, а на **имя провайдера**.

```108:109:src/types/widgets.ts
  /** Последняя постановка на стол для каждого провайдера. */
  pinned: Partial<Record<HomeWidgetName, WidgetDraft>>;
```

`draftForWidget` сначала смотрит `settings.pinned[widgetName]` (`timerWidget.tsx` 130–136). Все `TimerCircular` на столе делят один черновик. Повторный pin того же типа перезаписывает оформление (`useWidgetStudio.ts` 316–322).

Запись снимка происходит **до** подтверждения лаунчера. Если пользователь закрыл системный диалог pin, `pinned` уже новый, и `persist` уже запланировал `refreshHomeWidgets` (`useWidgetStudio.ts` 141, 319–322). Старые плитки этого типа получают новое оформление, даже если новый виджет на стол не встал.

Любая запись студии обновляет стол:

- `persist` всегда вызывает `scheduleHomeWidgetRefresh` (`useWidgetStudio.ts` 77–84, 141).
- Сюда входят `saveWidget`, `deleteSavedWidget`, `setFamily`, `pinWidget` (`useWidgetStudio.ts` 168–322).
- `refreshHomeWidgets` заново читает студию и рисует каждый установленный id (`timerWidget.tsx` 677–704).

Отдельно от студии стол перерисовывают смена темы (`ThemeProvider.tsx` 40–42) и тик таймера (`useServiceTimer.ts` 115–116, 405–423). Для цифр это нужно. Для фото, цвета, единиц и выбранного события — нет: сейчас `buildNamedHomeWidget` каждый раз заново берёт оформление из текущей студии.

Если `pinned[name]` пуст (виджет добавили из системного списка лаунчера, без кнопки «На рабочий стол»), `draftForWidget` падает на общие поля `settings.timer` / `holiday` / `stats` или на `defaultDraft` (`timerWidget.tsx` 150–185). Тогда правка семейных настроек тоже меняет стол. Поля `updateTimer` / `updateHoliday` / `updateStats` в текущих экранах не вызываются, но fallback живой.

`WIDGET_DELETED` натив шлёт (`RNWidgetProvider.java` 73–80), JS его глотает (`widgetTaskHandler.tsx` 32–34). Снимок и кропы после снятия виджета не чистятся. Карта `pinned` не знает про `widgetId`.

Редактор открывает каталог с `defaultDraft`, а не с уже стоящим на столе снимком (`WidgetEditorScreen.tsx` 91–99). Пользователь правит «тот же» виджет, жмёт «На рабочий стол» — и все экземпляры этого провайдера меняются. Это воспринимается как «я изменил виджет в приложении, и он изменился на столе».

**План исправления**

1. Ввести хранилище экземпляров: `widgetId` → снимок оформления (каталог, размер, цвет, фото, focus, dim, единицы, закреплённое событие). Писать снимок в `WIDGET_ADDED`, не в момент нажатия кнопки.
2. `draftForWidget` / `buildNamedHomeWidget` для стола читать снимок экземпляра. Живые данные (дни, прогресс, ближайшее событие в режиме «ближайший») подмешивать отдельно.
3. `refreshHomeWidgets` после правки студии, сохранения или смены темы не трогать замороженное оформление. Обновлять только цифры и даты.
4. Повторный pin того же провайдера создаёт новый экземпляр со своим снимком и не переписывает уже стоящие плитки.
5. Обработать `WIDGET_DELETED`: удалить снимок, кроп и запись pin для этого id.
6. Виджет из системного списка лаунчера при первом `WIDGET_ADDED` получает снимок текущего черновика каталога либо явный default, дальше живёт отдельно.
7. Кнопка «На рабочий стол» пишет pending-снимок, а в карту экземпляров переносит его только после фактического `WIDGET_ADDED`. Отмена диалога не должна менять уже стоящие виджеты.

---

### 5.3 Форма виджета не зафиксирована, лаунчеры растягивают плитку непропорционально

**Приоритет: High**

**Что видно.** Плитка должна держать свою форму (2×2 квадрат, 4×1 полоска, 4×2, 2×4). Если лаунчер всё же меняет размер, масштаб должен быть пропорциональным. Сейчас на части лаунчеров виджет растягивается по ячейке, фото и сетка едут вместе с ней.

**Почему так.**

1. **`resizeMode: "none"` лаунчеры соблюдают не все.** В `app.json` у большинства провайдеров min = max и `resizeMode: "none"` (например 107–111). Xiaomi, Samsung, часть сторонних лаунчеров всё равно отдают ячейку больше min и шлют `WIDGET_RESIZED` (`RNWidgetProvider.java` 24–32). Код принимает фактические `width`/`height` и рисует `match_parent` (`WidgetFace.tsx` 26–29, `HolidayWidget.tsx` 38–43, `StatsWidget.tsx` 142–147, линейка и широкая сетка в `TimerWidget.tsx` 76–84).

2. **`TimerDotGrid` специально растягиваемый и один на три формы.**  
   `homeWidgetName('dotGrid')` всегда возвращает `TimerDotGrid` (`widgetDraft.ts` 195–196). В `app.json` у него `minWidth: 250dp`, `minHeight: 110dp`, `resizeMode: "horizontal|vertical"`, max 250×250 (строки 137–145). Форму 2×2 этот провайдер с завода не держит: лаунчер ставит минимум 4×2. Квадрат появляется только если ячейка случайно стала почти квадратной, через `inferWidgetPreviewSize` (`timerWidget.tsx` 200–206, `TimerWidget.tsx` 50–51). Плагин ещё и разрешает ужиматься до 110×110 (`withAndroidWidgetNativeFixes.js` 76–93).

3. **Раскладка прыгает от фактического размера ячейки.** `inferWidgetPreviewSize` и `layoutSizeForViewport` (`widgetDraft.ts` 81–95, `timerWidget.tsx` 108–117) меняют small/strip/wide/tall по текущим dp. Полоска 4×1 при высоте ячейки > 90 dp перестаёт быть полоской (`widgetLayout.test.ts` 23–26 это даже закрепляет). Событие на столе выбирает compact/strip по живому viewport (`HolidayWidget.tsx` 64–66), а не по зафиксированной форме провайдера.

4. **Пропорциональный масштаб есть только у содержимого, не у формы.** `widgetContentScale` берёт `min(width/design, height/design)` (`widgetLayout.ts` 27–36). Шрифты и отступы растут равномерно, но фон и корнень виджета заливают всю ячейку. При разном масштабе по осям плитка становится прямоугольником, фото растягивается `createScaledBitmap`.

5. **Квадрат зафиксирован только у круга, рамки и «маленькой» сетки.** Они центрируют квадрат `min(width, height)` (`TimerWidget.tsx` 52–73). Полоска, событие, статистика и широкая сетка этого не делают.

6. **Размеры в dp не совпадают с сеткой лаунчера.** Формула «1 ячейка ≈ 40 dp, дальше +70» даёт 110 / 250 / 40 (`widgetDraft.ts` 72–78). Реальная ячейка на Pixel, Samsung и Xiaomi другая. Pin передаёт те же dp как min и max options (`WidgetPinModule.kt` 22–27), лаунчер часто их игнорирует.

7. **`targetCellWidth` / `targetCellHeight` проставлены не всем.** Плагин добавляет их событию и статистике (`withAndroidWidgetNativeFixes.js` 125–129, 144–162). У `TimerCircular`, `TimerFrame`, `TimerLinear` этих полей нет. На Android 12+ лаунчер тогда хуже держит заявленную сетку. У сетки дней target всегда 4×2, даже если в редакторе выбрали 2×2 или 2×4.

8. **`WIDGET_SIZE_DP.strip.height = 40` при том, что 4×1 на многих столах выше.** Контент масштабируется от 40 dp, ячейка выше — форма уже не та, что в превью.

**План исправления**

1. Развести формы по провайдерам, как уже сделано для события и статистики: отдельные `TimerDotGridSmall` / `Wide` / `Tall` с жёсткими min = max, `resizeMode: "none"`, `targetCell` 2×2 / 4×2 / 2×4.
2. Для каждой формы записать в XML `minResizeWidth/Height` равными `maxResizeWidth/Height` и `targetCell*`. Проставить `targetCell` таймерам.
3. На `WIDGET_RESIZED` не принимать чужое соотношение сторон. Считать design-aspect формы, вписать плитку в ячейку с единым масштабом, поля ячейки оставить пустыми или в цвет фона. Корень рисовать в точных dp формы, не `match_parent` на всю ячейку.
4. Убрать выбор раскладки через `inferWidgetPreviewSize` для стола. Форма берётся из провайдера / снимка экземпляра. `inferWidgetPreviewSize` оставить только как диагностику.
5. Pin extras и XML держать в одних и тех же клетках, не только в dp «среднего» лаунчера.
6. Проверить Pixel Launcher, Samsung One UI, Xiaomi/HyperOS, Nova: постановка, запрет ручки resize, принудительный resize если лаунчер его всё же дал.

---

## 1. Критические баги и потенциальные краши

### 1.1 Headless-кроп падает в «просто уменьшить фото»

**Приоритет: High**  
Файлы: `src/utils/widgetBackgroundCrop.ts` 47–50, 73, 115–128; `src/utils/timerWidget.tsx` 603–606.  
См. раздел 5.1. На столе пользователь видит неверный кадр. Это не краш, но основной сценарий фото-виджета сломан.

**План.** Один устойчивый путь кадра без `Image.getSize`, без fallback на исходник.

### 1.2 `ImageWidget.getBitmapFromURL` может уронить отрисовку NPE / IllegalArgumentException

**Приоритет: High**  
Файл: `node_modules/react-native-android-widget/.../ImageWidget.java` 46–50. Патч в `withAndroidWidgetNativeFixes.js` 51–73 проверяет `null` только **после** возврата из `getBitmapFromURL`.

`BitmapFactory.decodeFile` возвращает `null`, если файла нет. Дальше `Bitmap.createScaledBitmap(null, …)` бросает NPE. `width`/`height` ≤ 0 дают `IllegalArgumentException`. Ловится только `IOException`. Headless-задача падает, плитка не обновляется. Если кроп вернул уже удалённый файл, это реальный путь.

**План.** В postinstall-патче: если bitmap == null или width/height < 1, вернуть null; ловить `RuntimeException`. На JS не передавать URI, которого нет на диске. Не удалять файл, пока на него ссылается снимок экземпляра.

### 1.3 Полный decode большого фото в процессе виджета

**Приоритет: High**  
Файлы: `ResourceUtils.java` 43–44; `widgetBackground.ts` 15–26; fallback `widgetBackgroundCrop.ts` 127.  
Исходник с камеры на 12 Мп декодируется целиком, без `inSampleSize`. На слабом устройстве headless-задача ловит OOM. Таймаут воркера 30 секунд (`RNWidgetBackgroundTaskWorker.java` 30–34).

**План.** При сохранении фона уменьшать файл. В `ImageWidget` декодировать с `inJustDecodeBounds` и sample под целевой размер. Не передавать исходный URI на стол.

### 1.4 Ошибка обновления глотается, плитка остаётся пустой или старой

**Приоритет: High**  
Файл: `src/widgets/widgetTaskHandler.tsx` 20–30.  
`catch` рисует пустую модель только для `WIDGET_ADDED`. Для `WIDGET_UPDATE` и `WIDGET_RESIZED` после ошибки `renderWidget` не вызывается. Если первая отрисовка не успела, на столе остаётся системный placeholder. Если успела — висят старые цифры без сигнала.

**План.** На любой ошибке перерисовать последний удачный снимок экземпляра. Пустую модель использовать только если снимка ещё нет. Логировать `widgetId` и action.

### 1.5 Нулевой или чужой размер плитки

**Приоритет: Medium**  
Файлы: `RNWidgetUtil.java` 20–35, 47–65; `widgetTaskHandler.tsx` 16–19; `timerWidget.tsx` 101–106.  
Пока options пустые, патч берёт `info.minWidth` в пикселях и делит на density. На части прошивок `minWidth` уже в dp — размер завышается. Если и это 0, JS подставляет design size (`viewportForDraft`). Потом лаунчер присылает настоящий размер, плитка перекладывается. Для фото это ещё один неверный кадр.

**План.** Не угадывать единицы minWidth. Если options нули, рисовать design size формы из снимка. После первого ненулевого options пересчитать кадр один раз.

### 1.6 Гонка записи студии и headless-чтения

**Приоритет: Medium**  
Файлы: `useWidgetStudio.ts` 68–75, 132–141; `timerWidget.tsx` 539–551; `database/index.ts` 89–118.  
Запись идёт в основное соединение. Виджет читает новое соединение с `busy_timeout = 4000`. При долгой записи чтение может не увидеть свежий JSON или получить пустые ключи. Тогда `parseWidgetStudioSettings(null)` даёт дефолт, стол на кадр сбрасывается.

**План.** После записи дождаться flush, потом обновлять виджеты. В headless при пустом чтении не подменять снимок дефолтом, если на диске уже есть предыдущий кадр RemoteViews.

### 1.7 `refreshHomeWidgets` без защиты от параллельных запусков

**Приоритет: Medium**  
Файлы: `timerWidget.tsx` 677–708; `useWidgetStudio.ts` 77–84; `useServiceTimer.ts` 405–423.  
Таймер, студия и тема могут запустить обновление одновременно. Нет mutex. Два прохода кропа пишут в одни и те же файлы (`widgetBackgroundCrop.ts` 108–113: если destination уже есть, копия пропускается). Возможен кадр от предыдущего focus.

**План.** Одна очередь обновления виджетов. Кроп писать во временный файл и атомарно заменять destination. Ключ кропа включать mtime исходника.

### 1.8 Удаление файла фона, пока виджет на него ссылается

**Приоритет: Medium**  
Файлы: `WidgetBackgroundScreen.tsx` 67–76, 98–106; `useWidgetStudio.ts` 291–312; `widgetBackground.ts` 28–34.  
`dropUriIfUnused` смотрит только `studio.settings`. Черновик сессии туда не входит. Сценарий: открыли сохранённый виджет, заменили фото, сессия держит новый URI, старый ещё нужен стоящему на столе снимку через `pinned`. Сейчас `widgetBackgroundUris` включает `pinned` (`widgetStudio.ts` 167–176) — это спасает текущую схему. После перехода на снимки экземпляров проверка обязана смотреть и их, иначе стол получит битый URI и пункт 1.2.

`removeWidgetBackground` сравнивает префикс с `getBackgroundDirectory()` без нормализации `file://` (`widgetBackground.ts` 29). Если URI без схемы, файл не удалится. Если путь с `..`, префиксная проверка слабая.

**План.** Нормализовать URI. Удалять только файлы внутри каталога фонов. Перед удалением проверять saved, session, pending pin и снимки экземпляров.

### 1.9 `RNWidgetProvider.onReceive` без проверки action / clickAction

**Приоритет: Medium**  
Файл: `RNWidgetProvider.java` 49–67.  
`incomingIntent.getAction().startsWith(...)` упадёт при `action == null`. `switch` по `clickAction` упадёт при `null`. Это код библиотеки, в приложении клик всегда `OPEN_APP`, но чужой broadcast с префиксом пакета теоретически возможен.

**План.** Патч: ранний return при null. Либо форк провайдера.

### 1.10 `saveWidget` без обработки ошибки записи

**Приоритет: Medium**  
Файл: `WidgetEditorScreen.tsx` 334–338.  
`studio.saveWidget(...).then(...)` без `catch`. Ошибка `setConfig` станет unhandled rejection, алерт «Сохранено» не отличит успех от провала, `bindSaved` не вызовется.

**План.** `try/catch`, алерт об ошибке, не закрывать сценарий как успешный.

### 1.11 Таймаут headless 30 секунд при кропе

**Приоритет: Medium**  
Файлы: `RNWidgetBackgroundTaskWorker.java` 30–34; `timerWidget.tsx` 590–606.  
Кроп большого фото + чтение базы + SVG сетки на 365 клеток могут не уложиться. Задача убивается, плитка не обновляется.

**План.** Готовить кроп в приложении до pin. В headless только читать готовые файлы и считать цифры.

### 1.12 `homeWidgetElement` для неизвестного таймера подставляет круг

**Приоритет: Low**  
Файл: `homeWidgetElement.tsx` 27.  
`models.timers[name] ?? models.timers.TimerCircular`. Если модель не собралась, на столе окажется чужой вид. `buildNamedHomeWidget` кладёт props в `models.timers[widgetName]` и дублирует в `TimerCircular` (`timerWidget.tsx` 650–651) — костыль вокруг этого fallback.

**План.** Явный switch по имени, без запасного круга. Неизвестный провайдер — пустая плитка и лог.

---

## 2. Производительность

### 2.1 Домашние виджеты обновляются каждую минуту из‑за минут в сигнатуре таймера

**Приоритет: High**  
Файлы: `useServiceTimer.ts` 191–232, 405–423; `HomeScreen.tsx` 95 (`useServiceTimer()` с тиком по умолчанию); `timerWidget.tsx` 677–708.  
`timerViewSignature` включает `passed.minutes` и `remaining.minutes`. Раз в минуту `persistWidget` зовёт полный `refreshHomeWidgets`: чтение базы, 9 `getWidgetInfo`, кроп фото, SVG, `requestWidgetUpdateById` на каждый id. Виджетам минуты не нужны: они показывают дни / недели / месяцы / проценты. Вкладки обычно не размонтируют Home, тик живёт всё время, пока открыто приложение.

**План.** Для виджетов отдельная сигнатура без минут. Обновлять стол при смене дня, прогресса, темы и данных событий. Не дергать виджеты из секундного тика главного экрана.

### 2.2 Каждое обновление заново кадрирует фото

**Приоритет: High**  
Файлы: `timerWidget.tsx` 603–606, 693–702; `widgetBackgroundCrop.ts` 53–114.  
Даже при попадании в `cropCache` первый проход на процесс делает `Image.getSize` / `manipulateAsync`. Headless-процесс кэш приложения не видит. Минутный refresh из 2.1 умножает работу.

**План.** Готовый JPEG на экземпляр. Инвалидировать только при смене фото, focus или размера плитки.

### 2.3 `refreshHomeWidgets` обходит все типы и все id подряд

**Приоритет: Medium**  
Файл: `timerWidget.tsx` 688–704.  
Последовательный `await` по 9 именам и каждому экземпляру. Контекст грузится один раз — это хорошо. Кроп и SVG на каждый id — нет.

**План.** Обновлять только изменившиеся id. SVG и цифры считать один раз на форму, не на каждый id с тем же снимком.

### 2.4 Каталог виджетов поднимает несколько нативных preview сразу

**Приоритет: Medium**  
Файлы: `WidgetsScreen.tsx` 72–118, 181–182; `HomeWidgetPreview.tsx` 29–58; `WidgetPreview.tsx` 108–114.  
Каждая карточка: хук кропа, `useMemo` модели, `JSON.stringify` всей модели включая SVG (`HomeWidgetPreview.tsx` 30–42), `AndroidWidgetPreview`. На сетке из 4–8 карточек это тяжёлый первый кадр.

**План.** Для каталога оставить JS-превью или один общий кэш моделей. Не сериализовать SVG ради ключа. Кроп для карточек каталога не нужен: там sample без фото пользователя, но `defaultDraft` без фото всё равно дергает хук.

### 2.5 Сетка дней собирает SVG на сотни узлов при каждом обновлении

**Приоритет: Medium**  
Файл: `widgetGraphics.ts` 148–203; тест `widgetGraphics.test.ts` 25–32 (365 path).  
`fitWidgetDotGridLayout` перебирает число колонок (`timer/dotGrid.ts` 115–148). На каждом refresh это повторяется.

**План.** Кэш SVG по `(total, filled, shape, size, colors)`. Считать сетку при смене дня, не каждую минуту.

### 2.6 `loadHomeWidgetContext` в read-only открывает два соединения

**Приоритет: Medium**  
Файлы: `timerWidget.tsx` 541–551; `timerRecords.ts` 215–227; `database/index.ts` 89–118.  
Сначала `loadTimerRecordsReadOnly` открывает и закрывает БД, потом `getConfigsReadOnly` открывает снова.

**План.** Один read-only заход на все нужные ключи, включая даты таймера.

### 2.7 `getConfigs` в не-readOnly пути студии читает ключи по одному

**Приоритет: Low**  
Файл: `timerWidget.tsx` 550–556.  
Ветка `readOnly: false` делает четыре отдельных `getConfig`. `refreshHomeWidgets` из приложения идёт именно этой веткой (`timerWidget.tsx` 688). Есть `getConfigs` на несколько ключей (`database/index.ts` 193–214).

**План.** Всегда читать пачкой, как в read-only ветке.

### 2.8 `persistWidgetBackground` копирует оригинал без сжатия

**Приоритет: Medium**  
Файл: `widgetBackground.ts` 15–26.  
Фон таймера перед копией уменьшается (`timerBackground.ts` 28–32). Фон виджета — нет. Дальше кроп и натив работают с тяжёлым файлом.

**План.** Та же схема, что у фона таймера: resize + JPEG.

### 2.9 Каталог и редактор считают `Dimensions.get('window')` на рендере

**Приоритет: Low**  
Файлы: `WidgetsScreen.tsx` 56; `WidgetEditorScreen.tsx` 138; `WidgetBackgroundScreen.tsx` 58.  
При повороте или split-screen ширина не обновится, пока экран не перерисуется по другой причине. Лишних тяжёлых вычислений мало, но сетка может разъехаться.

**План.** `useWindowDimensions`.

---

## 3. Архитектура и чистота кода

### 3.1 Оформление стола смешано с черновиком студии

**Приоритет: High**  
Файлы: `types/widgets.ts` 99–110; `timerWidget.tsx` 126–186; `useWidgetStudio.ts` 316–322.  
`WidgetStudioSettings` хранит UI-состояние каталога (`family`, `previewSize`), шаблоны `timer`/`holiday`/`stats`, сохранённые карточки и «последний pin на провайдер». Стол читает эту смесь. Нет сущности «экземпляр на рабочем столе». Отсюда баг 5.2.

**План.** Разделить: студия, сохранённые шаблоны, экземпляры стола. Рендер стола зависит только от экземпляра и живых данных таймера.

### 3.2 Два параллельных контура оформления

**Приоритет: Medium**  
Файлы: `types/widgets.ts` 147–185; `timerWidget.tsx` 137–185; `useWidgetStudio.ts` 182–257.  
Живы и черновик редактора, и старые поля `settings.timer` / `holiday` / `stats`, и флаги `flexibleDotGrid` / `flexibleStats`. Экраны пишут в черновик и `savedWidgets`. Fallback `draftForWidget` всё ещё читает старые поля. `percentDecimalPlaces` в студии парсится (`widgetStudio.ts` 87–96), на виджете зашито `decimals = 2` (`timerWidget.tsx` 212).

**План.** Убрать мёртвые поля из записи и из fallback. Проценты виджета брать из снимка или из настроек таймера явно.

### 3.3 `timerWidget.tsx` совмещает данные, кроп, раскладку и обновление стола

**Приоритет: Medium**  
Файл: `src/utils/timerWidget.tsx` (716 строк).  
В одном модуле: загрузка контекста, выбор черновика, два разных кропа, сборка трёх видов props, пустые модели, refresh всех провайдеров. Функции `buildNativeTimerWidgetProps` (188–285) и `draftForWidget` (126–186) трудно проверять отдельно.

**План.** Разнести: `widgetStudioRepository`, `widgetAppearanceSnapshot`, `widgetBackgroundCrop`, `buildTimer/Holiday/StatsProps`, `refreshHomeWidgets`.

### 3.4 Два кропа с разным поведением

**Приоритет: High**  
Файлы: `timerWidget.tsx` 424–474 и 414–421; `widgetBackgroundCrop.ts` 53–130.  
`cropCoverWidgetBackground` и `resolveWidgetBackgroundImage` дублируют cover-математику и расходятся в получении размера, resize и fallback. Баг 5.1 сидит в этом расхождении.

**План.** Одна функция `cropWidgetCover(...)`. Оба вызова удалить.

### 3.5 Превью в приложении дублирует нативную вёрстку

**Приоритет: Medium**  
Файлы: `HomeWidgetPreview.tsx` 64–336; `WidgetStatsDisplay.tsx`; `WidgetHolidayDisplay.tsx`.  
На Android превью идёт через `AndroidWidgetPreview`. JS-копия `JsTimer` / `JsHoliday` / `JsStats` не масштабируется через `widgetContentScale` и расходится с `TimerWidget` / `HolidayWidget` / `StatsWidget`. `WidgetStatsDisplay` и `WidgetHolidayDisplay` нигде не импортируются.

**План.** Удалить неиспользуемые display-компоненты. JS-превью оставить только для окружения без нативного модуля и сверять с нативными константами.

### 3.6 Мёртвые API студии и сборки моделей

**Приоритет: Low**  
Файлы: `useWidgetStudio.ts` 89–101, 182–257, 361–368; `timerWidget.tsx` 655–675; `widgetStudio.ts` 218–235.  
Не вызываются с экранов: `updateTimer`, `updateHoliday`, `updateStats`, `pickBackground`, `clearBackground`, `setFlexibleDotGrid`, `setFlexibleStats`. `loadHomeWidgetModels` без `widgetName` собирает все модели подряд и нигде не импортируется. `resolveWidgetHoliday` жив только в тесте.

**План.** Либо подключить, либо удалить вместе с полями, которые они обслуживают. Тест перевести на `resolveWidgetUpcomingItem`.

### 3.7 `TimerDotGrid` совмещает три формы в одном провайдере

**Приоритет: High**  
Файлы: `widgetDraft.ts` 195–196; `app.json` 137–145; `timerWidget.tsx` 200–206.  
Событие и статистика уже разведены по провайдерам. Сетка — нет. Это ломает фиксацию формы (5.3) и постановку 2×2.

**План.** Три провайдера либо жёсткий размер в снимке экземпляра плюс letterbox. Предпочтительно три провайдера, как у статистики.

### 3.8 Раскладка стола выводится из случайного размера ячейки

**Приоритет: High**  
Файлы: `widgetDraft.ts` 81–95; `HolidayWidget.tsx` 64; `StatsWidget.tsx` 260–269; `timerWidget.tsx` 108–117.  
`inferWidgetPreviewSize` — эвристика по ratio. Для зафиксированной формы она не нужна и вредна.

**План.** На столе layout = форма провайдера. Эвристику не использовать в `HolidayWidgetBody` / `layoutSizeToStatsLayout` при отрисовке экземпляра.

### 3.9 Плагин правит чужой `node_modules` и XML после prebuild

**Приоритет: Medium**  
Файл: `plugins/withAndroidWidgetNativeFixes.js` 8–20, 113–129; `package.json` 12.  
`postinstall` патчит библиотеку по точному тексту. Обновление `react-native-android-widget` молча отключит патч: `if (!source.includes(needle)) return source`. Маркер не даст повторно наложить уже изменённый файл. XML патчится только если `android/` уже есть.

**План.** Зафиксировать версию библиотеки. Патч проверять тестом после install. Лучше свой форк/`patch-package` с явной ошибкой, если needle не найден. Цель — уйти от патча, когда кроп и размер будут на стороне приложения.

### 3.10 Каталог открывает редактор с `flexible: true` всегда для сетки, статистики и события

**Приоритет: Medium**  
Файлы: `WidgetsScreen.tsx` 47–49, 66–69; `WidgetEditorScreen.tsx` 83–87.  
`hasFlexibleSizes` не читает `flexibleDotGrid` / `flexibleStats`. Флаги в настройках есть, каталог их не использует. Для события несколько размеров включены всегда (`widgetSizeChoices` 172–173). Это расходится с подписью «Разные размеры» на карточке (`WidgetsScreen.tsx` 83, 187–201): у события ярлык есть, выбор размера в редакторе тоже есть.

**План.** Один источник правды для «можно ли менять форму до pin». После pin форма экземпляра больше не меняется из приложения.

### 3.11 Редактор — большой экран со всей логикой черновика

**Приоритет: Low**  
Файл: `WidgetEditorScreen.tsx` (403 строки).  
Превью, размеры, единицы, событие рамки, цвет, сохранение и pin в одном компоненте. Само по себе терпимо, но pin/save без общей обработки ошибок.

**План.** Вынести нижние действия и сборку preview-props. Ошибки сохранения/pin показывать явно.

### 3.12 Дублирование `requestPinWidget`

**Приоритет: Low**  
Файлы: `src/utils/widgetPin.ts`; `modules/widget-pin/src/requestPinWidget.ts`; `modules/widget-pin/index.ts` (`export {}`).  
Два одинаковых JS-входа. Приложение импортирует `@/utils/widgetPin`. Модульный `index.ts` пустой.

**План.** Один экспорт из `widget-pin`, утилита приложения только реэкспортирует.

### 3.13 Наследие `TimerWidget`

**Приоритет: Low**  
Файлы: `timerWidget.tsx` 131–148, 392; `widgetDraft.ts` 209–211; `homeWidgetElement.tsx` 27.  
Старое имя провайдера ещё обрабатывается, в `app.json` его нет.

**План.** Оставить миграцию на один релиз либо убрать, если старых установок нет.

### 3.14 Нет тестов на кроп, pin-снимок и фиксацию формы

**Приоритет: Medium**  
Есть тесты графики, студии и scale (`widgetGraphics.test.ts`, `widgetStudio.test.ts`, `widgetLayout.test.ts`). Нет тестов `coverCrop` в связке с виджетом, fallback без кадра, `draftForWidget` после правки студии, поведения `WIDGET_RESIZED`.

**План.** Добавить unit-тесты на эти контракты до правок UI.

---

## 4. Безопасность и работа с данными

### 4.1 `backgroundImageUri` принимается любой строкой

**Приоритет: Medium**  
Файлы: `widgetDraft.ts` 313; `widgetStudio.ts` 58–63; `WidgetFace.tsx` 26–36.  
Парсер проверяет только `typeof === 'string'`. На отрисовке остаются лишь `file://`. `resolveWidgetBackgroundImage` для не-`file://` возвращает URI как есть (`widgetBackgroundCrop.ts` 60–62). До виджета чужой путь не доходит, но в JSON студии может лежать что угодно. `http(s)` в нативе открыл бы сеть (`ResourceUtils.java` 45–47, 102–107), если URI пройдёт `file://`-фильтр не будет.

**План.** Принимать только файлы внутри `documentDirectory/widget-background/`. Остальное обнулять при разборе.

### 4.2 `WidgetPinModule` не проверяет имя провайдера

**Приоритет: Medium**  
Файл: `WidgetPinModule.kt` 14–28.  
`widgetName` склеивается в `ComponentName(..., ".widget.$widgetName")`. Сейчас имя даёт `homeWidgetName`. Если позже имя придёт снаружи, можно запросить pin несуществующего или чужого класса внутри пакета.

**План.** Белый список из девяти (позже — больше) имён. Иначе reject.

### 4.3 Pin не проверяет, что провайдер реально есть в манифесте

**Приоритет: Low**  
Файл: `WidgetPinModule.kt` 21–28.  
`requestPinAppWidget` вернёт false / бросит, JS покажет общий алерт. Отдельной диагностики нет.

**План.** Перед pin проверить `getInstalledProviders`. В лог писать `widgetName`.

### 4.4 Контекст pin: Activity, иначе React context

**Приоритет: Medium**  
Файл: `WidgetPinModule.kt` 15–16.  
`requestPinAppWidget` с application context на части прошивок не показывает диалог. Код берёт `currentActivity ?: reactContext`. Если Activity нет, пользователь увидит отказ лаунчера.

**План.** Требовать Activity. Если её нет — понятная ошибка, без записи снимка.

### 4.5 Нет подтверждения, что виджет реально появился на столе

**Приоритет: Medium**  
Файлы: `WidgetPinModule.kt` 28; `useWidgetStudio.ts` 330–332.  
`requestPinAppWidget` возвращает true, если запрос ушёл. Успех pin сейчас не отличается от «пользователь ещё не подтвердил». Снимок уже записан (5.2). SuccessCallback `PendingIntent` не передаётся (`null`).

**План.** PendingIntent на свой receiver. Снимок экземпляра создавать в `WIDGET_ADDED`. До этого pending-черновик не применять к уже стоящим id.

### 4.6 Файлы кропа копятся без уборки

**Приоритет: Medium**  
Файлы: `widgetBackgroundCrop.ts` 39–45, 99–113.  
Имя `crop-${hash}.jpg`, 32-битный hash. Коллизия перезапишет чужой кадр или отдаст неверный файл из‑за `if (!existing.exists)`. Старые кропы не удаляются при смене фото, размера и снятии виджета. `clearWidgetBackgrounds` чистит весь каталог, но точечной уборки нет.

**План.** Имя от SHA-256 ключа. Удалять кропы экземпляра в `WIDGET_DELETED`. Периодически чистить файлы без ссылок.

### 4.7 Жёстко зашитые цвета и тексты

**Приоритет: Low**  
Файлы: `widgetInk.ts` 3–7; `HomeWidgetPreview.tsx` 113; `WidgetBackgroundScreen.tsx` 309; `StatsWidget.tsx` 161–163.  
Цвета фото-текста и пустые подписи зашиты. Для этого приложения это часть оформления, не секрет. Риск только в рассинхроне превью и стола.

**План.** Одна палитра `widgetInk` для всех поверхностей.

### 4.8 Логи кропа в проде без деталей

**Приоритет: Low**  
Файлы: `widgetBackgroundCrop.ts` 116, 126; `logger.ts` 51–53.  
В проде в лог уходит только «Не удалось кадрировать фон виджета», без URI и размера. Расследовать баг 5.1 по полевым логам трудно. В dev стек пишется.

**План.** В лог класть код причины (`getSize`, `manipulate`, `missing-file`) без полного пути пользователя.

### 4.9 Разрешения на медиа широкие, для виджета используется picker

**Приоритет: Low**  
Файлы: `app.json` 27–32; `WidgetBackgroundScreen.tsx` 82–90.  
В манифесте есть `READ/WRITE_EXTERNAL_STORAGE`. Выбор фона идёт через `expo-image-picker` и `pickImageAssets`. Для SDK 51 на новых Android picker обычно не требует широкого storage. Лишние permission сами по себе не дают виджету читать чужие файлы, но расширяют поверхность.

**План.** Оставить только то, что требует picker на minSdk 26. Не читать произвольные пути из JSON студии (4.1).

### 4.10 `updatePeriodMillis: 1800000` — единственное фоновое обновление без приложения

**Приоритет: Medium**  
Файл: `app.json`, поле у каждого виджета, нижняя граница библиотеки 30 минут (`app.plugin.js` 208–209).  
Пока приложение закрыто, цифры на столе обновляются раз в 30 минут. Для дней это обычно терпимо. После полуночи виджет может до получаса показывать вчерашнее число. Это не уязвимость, но дыра в данных на столе.

**План.** Оставить период 30 минут как страховку. Дополнительно будить обновление по `DATE_CHANGED` / `TIME_SET`, если понадобится смена суток без открытия приложения.

### 4.11 Валидация pin-размеров

**Приоритет: Low**  
Файлы: `widgetPin.ts` 10–20; `WidgetPinModule.kt` 14, 22–26.  
`widthDp`/`heightDp` приводятся к `int` без проверки диапазона. Сейчас их даёт `WIDGET_SIZE_DP`. Отрицательное или нулевое значение лаунчер обработает непредсказуемо.

**План.** Принимать только размеры из таблицы форм.

---

## Сводка по приоритетам

| ID | Тема | Приоритет |
| --- | --- | --- |
| 5.1 | Фото на столе не кадрируется | High |
| 5.2 | Правка в приложении меняет виджет на столе | High |
| 5.3 | Форма плитки не зафиксирована | High |
| 1.2 | NPE в `ImageWidget` при битом файле | High |
| 1.3 | Полный decode большого фото | High |
| 1.4 | Ошибка update не перерисовывает плитку | High |
| 2.1 | Обновление стола раз в минуту | High |
| 2.2 | Повторный кроп на каждый refresh | High |
| 3.1 | Нет снимка экземпляра | High |
| 3.4 | Два разных кропа | High |
| 3.7 | Один провайдер сетки на три формы | High |
| 3.8 | Раскладка от эвристики размера | High |
| 1.5–1.11 | Размер, гонки, удаление файлов, таймаут | Medium |
| 2.3–2.8 | Лишняя работа preview, SVG, БД, оригинал фото | Medium |
| 3.2–3.3, 3.5, 3.9–3.10, 3.14 | Дубли, плагин, флаги, нет тестов | Medium |
| 4.1–4.2, 4.4–4.6, 4.10 | URI, pin, файлы, период обновления | Medium |
| Остальное | Мёртвый код, мелкие края | Low |

Рекомендуемый порядок работ, когда правки будут разрешены

1. Заморозить оформление экземпляра по `widgetId` и перестать перерисовывать внешний вид из студии (5.2, 3.1).
2. Один cover-кроп без `Image.getSize` и без fallback на целое фото; готовый JPEG до отрисовки стола (5.1, 3.4, 1.3).
3. Зафиксировать форму: отдельные провайдеры сетки, letterbox при чужом resize, отказ от `inferWidgetPreviewSize` на столе (5.3, 3.7, 3.8).
4. Убрать минутный refresh и кроп с каждого тика (2.1, 2.2).
5. Закрыть NPE `ImageWidget`, уборку файлов и белый список pin (1.2, 4.1, 4.2, 4.6).

Проверка после исправлений, уже на устройстве: портретное фото на 2×2 и 4×1 совпадает с кадром редактора; правка сохранённого виджета не меняет уже стоящую плитку; на Pixel / Samsung / Xiaomi форма держится, при принудительном resize масштаб равномерный.
