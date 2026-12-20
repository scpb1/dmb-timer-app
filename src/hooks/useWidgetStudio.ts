import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { registerMemoryCacheReset } from '@/services/memoryCaches';
import { CONFIG_KEYS } from '@/types/config';
import {
  DEFAULT_WIDGET_STUDIO,
  WIDGET_CATALOG_LABELS,
  type WidgetDraft,
  type WidgetFamily,
  type WidgetHolidayAppearance,
  type WidgetStatsAppearance,
  type WidgetStudioSettings,
  type WidgetTimerAppearance,
} from '@/types/widgets';
import { getConfig, setConfig } from '@/services/database';
import { pickImageAssets } from '@/utils/pickImageAssets';
import { persistWidgetBackground, removeWidgetBackground } from '@/utils/widgetBackground';
import { logger } from '@/utils/logger';
import {
  parseWidgetStudioSettings,
  serializeWidgetStudioSettings,
} from '@/utils/widgetStudio';
import { refreshHomeWidgets } from '@/utils/timerWidget';
import { homeWidgetName, WIDGET_SIZE_DP } from '@/utils/widgetDraft';
import { requestPinWidget } from '@/utils/widgetPin';

let refreshHandle: ReturnType<typeof setTimeout> | null = null;
let studioWriteChain: Promise<void> = Promise.resolve();
let studioCache: WidgetStudioSettings | null = null;

function createStudioState(): WidgetStudioSettings {
  return {
    ...DEFAULT_WIDGET_STUDIO,
    timer: { ...DEFAULT_WIDGET_STUDIO.timer },
    holiday: { ...DEFAULT_WIDGET_STUDIO.holiday },
    stats: { ...DEFAULT_WIDGET_STUDIO.stats },
    savedWidgets: [],
    pinned: {},
  };
}

function cloneStudio(settings: WidgetStudioSettings): WidgetStudioSettings {
  return {
    ...settings,
    timer: { ...settings.timer },
    holiday: { ...settings.holiday },
    stats: { ...settings.stats },
    savedWidgets: settings.savedWidgets.map((widget) => ({ ...widget })),
    pinned: { ...settings.pinned },
  };
}

registerMemoryCacheReset(() => {
  studioCache = null;
});

function enqueueStudioWrite(work: () => Promise<void>): Promise<void> {
  const next = studioWriteChain.then(work, work);
  studioWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function scheduleHomeWidgetRefresh() {
  if (refreshHandle) {
    clearTimeout(refreshHandle);
  }
  refreshHandle = setTimeout(() => {
    void refreshHomeWidgets();
  }, 450);
}

interface UseWidgetStudioResult {
  isLoading: boolean;
  settings: WidgetStudioSettings;
  setFamily: (family: WidgetFamily) => Promise<void>;
  updateSettings: (partial: Partial<WidgetStudioSettings>) => Promise<void>;
  updateTimer: (partial: Partial<WidgetTimerAppearance>) => Promise<void>;
  updateHoliday: (partial: Partial<WidgetHolidayAppearance>) => Promise<void>;
  updateStats: (partial: Partial<WidgetStatsAppearance>) => Promise<void>;
  pickBackground: (family: WidgetFamily) => Promise<void>;
  clearBackground: (family: WidgetFamily) => Promise<void>;
  setFlexibleDotGrid: (value: boolean) => Promise<void>;
  setFlexibleStats: (value: boolean) => Promise<void>;
  saveWidget: (draft: WidgetDraft, savedId?: string | null) => Promise<string>;
  deleteSavedWidget: (id: string) => Promise<void>;
  pinWidget: (draft: WidgetDraft) => Promise<void>;
}

function appearanceUri(
  settings: WidgetStudioSettings,
  family: WidgetFamily,
): string | null {
  return settings[family].backgroundImageUri;
}

function withBackgroundUri(
  current: WidgetStudioSettings,
  family: WidgetFamily,
  uri: string | null,
): WidgetStudioSettings {
  if (family === 'timer') {
    return { ...current, timer: { ...current.timer, backgroundImageUri: uri } };
  }
  if (family === 'holiday') {
    return { ...current, holiday: { ...current.holiday, backgroundImageUri: uri } };
  }
  return { ...current, stats: { ...current.stats, backgroundImageUri: uri } };
}

function useWidgetStudioController(): UseWidgetStudioResult {
  const [isLoading, setIsLoading] = useState(() => studioCache == null);
  const [settings, setSettings] = useState<WidgetStudioSettings>(() =>
    studioCache ? cloneStudio(studioCache) : createStudioState(),
  );
  const settingsRef = useRef(settings);
  const localRevisionRef = useRef(0);

  const persist = useCallback(async (patch: (current: WidgetStudioSettings) => WidgetStudioSettings) => {
    localRevisionRef.current += 1;
    const next = patch(settingsRef.current);
    settingsRef.current = next;
    studioCache = next;
    setSettings(next);
    await enqueueStudioWrite(() =>
      setConfig(CONFIG_KEYS.WIDGET_STUDIO_DATA, serializeWidgetStudioSettings(next)),
    );
    scheduleHomeWidgetRefresh();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const raw = await getConfig(CONFIG_KEYS.WIDGET_STUDIO_DATA);
        if (!cancelled && localRevisionRef.current === 0) {
          const parsed = parseWidgetStudioSettings(raw);
          settingsRef.current = parsed;
          studioCache = parsed;
          setSettings(parsed);
        }
      } catch (error) {
        logger.error('Не удалось прочитать настройки виджетов', error);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSettings = useCallback(
    async (partial: Partial<WidgetStudioSettings>) => {
      await persist((current) => ({ ...current, ...partial }));
    },
    [persist],
  );

  const setFamily = useCallback(
    async (family: WidgetFamily) => {
      await persist((current) => ({ ...current, family }));
    },
    [persist],
  );

  const updateTimer = useCallback(
    async (partial: Partial<WidgetTimerAppearance>) => {
      await persist((current) => ({ ...current, timer: { ...current.timer, ...partial } }));
    },
    [persist],
  );

  const updateHoliday = useCallback(
    async (partial: Partial<WidgetHolidayAppearance>) => {
      await persist((current) => ({ ...current, holiday: { ...current.holiday, ...partial } }));
    },
    [persist],
  );

  const updateStats = useCallback(
    async (partial: Partial<WidgetStatsAppearance>) => {
      await persist((current) => ({ ...current, stats: { ...current.stats, ...partial } }));
    },
    [persist],
  );

  const pickBackground = useCallback(
    async (family: WidgetFamily) => {
      try {
        const assets = await pickImageAssets({
          source: 'library',
          deniedMessage: 'Разрешите доступ к галерее, чтобы выбрать фон виджета',
          picker: {
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsMultipleSelection: false,
            quality: 0.85,
          },
        });
        const sourceUri = assets?.[0]?.uri ?? null;
        if (!sourceUri) {
          return;
        }

        const savedUri = await persistWidgetBackground(sourceUri);
        const previous = appearanceUri(settingsRef.current, family);
        await persist((current) => withBackgroundUri(current, family, savedUri));
        try {
          await removeWidgetBackground(previous);
        } catch (error) {
          logger.error('Не удалось удалить прежний фон виджета', error);
        }
      } catch (error) {
        logger.error('Не удалось выбрать фон виджета', error);
        Alert.alert('Ошибка', 'Не получилось сохранить фото для виджета');
      }
    },
    [persist],
  );

  const clearBackground = useCallback(
    async (family: WidgetFamily) => {
      const previous = appearanceUri(settingsRef.current, family);
      await persist((current) => withBackgroundUri(current, family, null));
      await removeWidgetBackground(previous);
    },
    [persist],
  );

  const setFlexibleDotGrid = useCallback(
    async (flexibleDotGrid: boolean) => {
      await persist((current) => ({ ...current, flexibleDotGrid }));
    },
    [persist],
  );

  const setFlexibleStats = useCallback(
    async (flexibleStats: boolean) => {
      await persist((current) => ({ ...current, flexibleStats }));
    },
    [persist],
  );

  const saveWidget = useCallback(
    async (draft: WidgetDraft, savedId?: string | null) => {
      const id =
        savedId && settingsRef.current.savedWidgets.some((widget) => widget.id === savedId)
          ? savedId
          : `saved-${Date.now()}`;
      await persist((current) => {
        const name = WIDGET_CATALOG_LABELS[draft.catalogId];
        const exists = current.savedWidgets.some((widget) => widget.id === id);
        if (exists) {
          return {
            ...current,
            savedWidgets: current.savedWidgets.map((widget) =>
              widget.id === id
                ? { ...draft, id: widget.id, name: widget.name, savedAt: Date.now() }
                : widget,
            ),
          };
        }
        return {
          ...current,
          savedWidgets: [
            { ...draft, id, name, savedAt: Date.now() },
            ...current.savedWidgets,
          ],
        };
      });
      return id;
    },
    [persist],
  );

  const deleteSavedWidget = useCallback(
    async (id: string) => {
      const removed = settingsRef.current.savedWidgets.find((widget) => widget.id === id);
      await persist((current) => ({
        ...current,
        savedWidgets: current.savedWidgets.filter((widget) => widget.id !== id),
      }));
      const uri = removed?.backgroundImageUri;
      if (!uri) {
        return;
      }
      const stillUsed = [
        settingsRef.current.timer.backgroundImageUri,
        settingsRef.current.holiday.backgroundImageUri,
        settingsRef.current.stats.backgroundImageUri,
        ...settingsRef.current.savedWidgets.map((widget) => widget.backgroundImageUri),
        ...Object.values(settingsRef.current.pinned).map((draft) => draft?.backgroundImageUri),
      ].includes(uri);
      if (!stillUsed) {
        await removeWidgetBackground(uri);
      }
    },
    [persist],
  );

  const pinWidget = useCallback(
    async (draft: WidgetDraft) => {
      const widgetName = homeWidgetName(draft.catalogId, draft.size);
      await persist((current) => ({
        ...current,
        pinned: { ...current.pinned, [widgetName]: { ...draft } },
      }));

      if (Platform.OS !== 'android') {
        Alert.alert('Рабочий стол', 'Виджет на домашний экран пока ставится только на Android.');
        return;
      }

      const size = WIDGET_SIZE_DP[draft.size];
      try {
        const result = await requestPinWidget(widgetName, size.width, size.height);
        if (result === 'pinned') {
          return;
        }
        if (result === 'unavailable') {
          Alert.alert(
            'Нужна новая сборка',
            'Настройки виджета сохранены. Поставить его на стол получится после сборки приложения с этой версией.',
          );
          return;
        }
        Alert.alert(
          'Лаунчер не дал поставить виджет',
          'Удерживайте палец на рабочем столе, откройте «Виджеты» и выберите «Счётчик ДДД». Оформление уже сохранено.',
        );
      } catch (error) {
        logger.error('Не удалось поставить виджет на рабочий стол', error);
        Alert.alert(
          'Не получилось поставить',
          'Нужна новая сборка приложения. После неё эта кнопка положит виджет на рабочий стол. Оформление уже сохранено.',
        );
      }
    },
    [persist],
  );

  return {
    isLoading,
    settings,
    setFamily,
    updateSettings,
    updateTimer,
    updateHoliday,
    updateStats,
    pickBackground,
    clearBackground,
    setFlexibleDotGrid,
    setFlexibleStats,
    saveWidget,
    deleteSavedWidget,
    pinWidget,
  };
}

const WidgetStudioContext = createContext<UseWidgetStudioResult | null>(null);

export function WidgetStudioProvider({ children }: { children: ReactNode }) {
  const value = useWidgetStudioController();
  return createElement(WidgetStudioContext.Provider, { value }, children);
}

export function useWidgetStudio(): UseWidgetStudioResult {
  const value = useContext(WidgetStudioContext);
  if (!value) {
    throw new Error('Настройки виджетов открыты вне своего стека');
  }
  return value;
}
