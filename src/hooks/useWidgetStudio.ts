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

import { registerMemoryCacheReset } from '@/services/memoryCaches';
import { CONFIG_KEYS } from '@/types/config';
import {
  DEFAULT_WIDGET_STUDIO,
  WIDGET_CATALOG_LABELS,
  type WidgetDraft,
  type WidgetFamily,
  type WidgetStudioSettings,
} from '@/types/widgets';
import { getConfig, setConfig } from '@/services/database';
import { removeWidgetBackground } from '@/utils/widgetBackground';
import { logger } from '@/utils/logger';
import {
  parseWidgetStudioSettings,
  serializeWidgetStudioSettings,
  widgetBackgroundUris,
} from '@/utils/widgetStudio';
import { homeWidgetName } from '@/utils/widgetDraft';
import { resolveWidgetBackgroundImage } from '@/utils/widgetBackgroundCrop';
import { sweepHomeWidgetCrops } from '@/utils/timerWidget';
import {
  enqueuePendingPin,
  loadWidgetInstanceStore,
  saveWidgetInstanceStore,
  widgetInstanceUris,
} from '@/utils/widgetInstances';
import { designSizeForHomeWidget, isHomeWidgetName } from '@/utils/widgetShape';
import { requestPinWidget } from '@/utils/widgetPin';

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

interface UseWidgetStudioResult {
  isLoading: boolean;
  settings: WidgetStudioSettings;
  setFamily: (family: WidgetFamily) => Promise<void>;
  updateSettings: (partial: Partial<WidgetStudioSettings>) => Promise<void>;
  saveWidget: (draft: WidgetDraft, savedId?: string | null) => Promise<string>;
  deleteSavedWidget: (id: string) => Promise<void>;
  pinWidget: (draft: WidgetDraft) => Promise<void>;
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
      if (uri) {
        const instances = await loadWidgetInstanceStore();
        const stillUsed = [...widgetBackgroundUris(settingsRef.current), ...widgetInstanceUris(instances)].includes(
          uri,
        );
        if (!stillUsed) {
          await removeWidgetBackground(uri);
        }
      }
      await sweepHomeWidgetCrops().catch((error) => {
        logger.error('Не удалось убрать старые кадры виджета', error);
      });
    },
    [persist],
  );

  const pinWidget = useCallback(
    async (draft: WidgetDraft) => {
      const widgetName = homeWidgetName(draft.catalogId, draft.size);
      if (!isHomeWidgetName(widgetName)) {
        Alert.alert('Не получилось поставить', 'Этот виджет нельзя положить на рабочий стол.');
        return;
      }
      const size = designSizeForHomeWidget(widgetName);
      if (draft.backgroundImageUri) {
        await resolveWidgetBackgroundImage({
          uri: draft.backgroundImageUri,
          focusX: draft.backgroundFocusX,
          focusY: draft.backgroundFocusY,
          widthDp: size.width,
          heightDp: size.height,
        });
      }
      const store = await loadWidgetInstanceStore();
      await saveWidgetInstanceStore(enqueuePendingPin(store, widgetName, draft));

      if (Platform.OS !== 'android') {
        Alert.alert('Рабочий стол', 'Виджет на домашний экран пока ставится только на Android.');
        return;
      }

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
    [],
  );

  return {
    isLoading,
    settings,
    setFamily,
    updateSettings,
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
