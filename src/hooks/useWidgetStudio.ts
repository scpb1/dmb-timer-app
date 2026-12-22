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
import { dropWidgetBackgroundIfUnused } from '@/utils/widgetBackground';
import { logger } from '@/utils/logger';
import {
  parseWidgetStudioSettings,
  serializeWidgetStudioSettings,
} from '@/utils/widgetStudio';
import { homeWidgetName, parseWidgetDraft } from '@/utils/widgetDraft';
import { resolveWidgetBackgroundImage } from '@/utils/widgetBackgroundCrop';
import { refreshHomeWidgets, sweepHomeWidgetCrops } from '@/utils/timerWidget';
import {
  dropPendingPin,
  enqueuePendingPin,
  mutateWidgetInstanceStore,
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
  const studioUnreadableRef = useRef(false);

  const persist = useCallback(async (patch: (current: WidgetStudioSettings) => WidgetStudioSettings) => {
    if (studioUnreadableRef.current) {
      throw new Error('widget-studio-store-corrupt');
    }
    localRevisionRef.current += 1;
    await enqueueStudioWrite(async () => {
      const previous = settingsRef.current;
      const next = patch(previous);
      settingsRef.current = next;
      studioCache = next;
      setSettings(next);
      try {
        await setConfig(CONFIG_KEYS.WIDGET_STUDIO_DATA, serializeWidgetStudioSettings(next));
      } catch (error) {
        settingsRef.current = previous;
        studioCache = previous;
        setSettings(previous);
        throw error;
      }
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const raw = await getConfig(CONFIG_KEYS.WIDGET_STUDIO_DATA);
        if (!cancelled && localRevisionRef.current === 0) {
          const parsed = parseWidgetStudioSettings(raw);
          studioUnreadableRef.current = false;
          settingsRef.current = parsed;
          studioCache = parsed;
          setSettings(parsed);
        }
      } catch (error) {
        if (error instanceof Error && error.message === 'widget-studio-store-corrupt') {
          studioUnreadableRef.current = true;
        }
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
          : `saved-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const canonical = parseWidgetDraft(draft);
      const previousUri = settingsRef.current.savedWidgets.find((widget) => widget.id === id)
        ?.backgroundImageUri;
      await persist((current) => {
        const name = WIDGET_CATALOG_LABELS[canonical.catalogId];
        const exists = current.savedWidgets.some((widget) => widget.id === id);
        if (exists) {
          return {
            ...current,
            savedWidgets: current.savedWidgets.map((widget) =>
              widget.id === id
                ? { ...canonical, id: widget.id, name: widget.name, savedAt: Date.now() }
                : widget,
            ),
          };
        }
        return {
          ...current,
          savedWidgets: [
            { ...canonical, id, name, savedAt: Date.now() },
            ...current.savedWidgets,
          ],
        };
      });
      if (previousUri && previousUri !== canonical.backgroundImageUri) {
        await dropWidgetBackgroundIfUnused(previousUri);
      }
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
      await dropWidgetBackgroundIfUnused(removed?.backgroundImageUri);
      await sweepHomeWidgetCrops().catch((error) => {
        logger.error('Не удалось убрать старые кадры виджета', error);
      });
      await refreshHomeWidgets().catch((error) => {
        logger.error('Не удалось перерисовать виджеты после удаления', error);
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
      if (Platform.OS !== 'android') {
        Alert.alert('Рабочий стол', 'Виджет на домашний экран пока ставится только на Android.');
        return;
      }

      const size = designSizeForHomeWidget(widgetName);
      const canonical = parseWidgetDraft(draft);
      let queued = false;
      try {
        if (canonical.backgroundImageUri) {
          await resolveWidgetBackgroundImage({
            uri: canonical.backgroundImageUri,
            focusX: canonical.backgroundFocusX,
            focusY: canonical.backgroundFocusY,
            widthDp: size.width,
            heightDp: size.height,
          });
        }
        await mutateWidgetInstanceStore((store) => ({
          store: enqueuePendingPin(store, widgetName, canonical),
          result: undefined,
        }));
        queued = true;

        const result = await requestPinWidget(widgetName, size.width, size.height);
        if (result === 'pinned') {
          return;
        }
        await mutateWidgetInstanceStore((store) => ({
          store: dropPendingPin(store, widgetName),
          result: undefined,
        }));
        queued = false;
        if (result === 'unavailable') {
          Alert.alert(
            'Нужна новая сборка',
            'Поставить виджет на стол получится после сборки приложения с этой версией.',
          );
          return;
        }
        Alert.alert(
          'Лаунчер не дал поставить виджет',
          'Удерживайте палец на рабочем столе, откройте «Виджеты» и выберите «Счётчик ДДД».',
        );
      } catch (error) {
        logger.error('Не удалось поставить виджет на рабочий стол', error);
        if (queued) {
          await mutateWidgetInstanceStore((store) => ({
            store: dropPendingPin(store, widgetName),
            result: undefined,
          })).catch(() => undefined);
        }
        const corrupt = error instanceof Error && error.message === 'widget-instance-store-corrupt';
        Alert.alert(
          'Не получилось поставить',
          corrupt
            ? 'Не удалось прочитать сохранённые виджеты. Попробуйте ещё раз после перезапуска приложения.'
            : 'Не получилось поставить виджет на рабочий стол. Попробуйте ещё раз.',
        );
      }
    },
    [],
  );

  return {
    isLoading,
    settings,
    setFamily,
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
