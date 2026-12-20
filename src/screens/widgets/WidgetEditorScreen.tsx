import { useEffect, useMemo, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { StackScreenProps } from '@react-navigation/stack';

import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SettingsDropdown } from '@/components/common/SettingsDropdown';
import { SettingsSegmented } from '@/components/common/SettingsSegmented';
import { WidgetExample } from '@/components/widgets/WidgetExample';
import { WidgetPreviewPlaceholder } from '@/components/widgets/WidgetPreview';
import { readPublishedTimerView, useServiceTimer } from '@/hooks/useServiceTimer';
import { useTimerUpcoming } from '@/hooks/useTimerUpcoming';
import { useWidgetStudio } from '@/hooks/useWidgetStudio';
import { COLOR_THEMES, layout, ThemeProvider, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { WidgetsStackParamList } from '@/types/navigation';
import type { ProgressBarMode, StatCardMode, TimerCenterDisplay } from '@/types/timer';
import {
  WIDGET_CATALOG_LABELS,
  WIDGET_HOLIDAY_MODE_LABELS,
  WIDGET_PREVIEW_SIZE_LABELS,
  type WidgetColorChoice,
  type WidgetDraft,
  type WidgetHolidayMode,
  type WidgetPreviewSize,
} from '@/types/widgets';
import {
  defaultDraft,
  defaultWidgetSize,
  isThemeColorChoice,
  widgetShowsCenterDisplay,
  widgetSizeChoices,
  widgetUnitOptions,
} from '@/utils/widgetDraft';
import {
  resolveFrameWidgetUpcoming,
  resolveWidgetUpcomingItem,
  widgetDraftUpcomingPinnedRef,
} from '@/utils/widgetStudio';
import type { TimerUpcomingRef } from '@/utils/timerUpcoming';
import { useWidgetEditorSession } from '@/screens/widgets/widgetEditorSession';

type Props = StackScreenProps<WidgetsStackParamList, 'WidgetEditor'>;

type FrameEventChoice = 'off' | 'nearest' | 'pinned';

const FRAME_EVENT_OPTIONS: { value: FrameEventChoice; label: string }[] = [
  { value: 'off', label: 'Выкл' },
  { value: 'nearest', label: 'Ближайшее' },
  { value: 'pinned', label: 'Закрепить' },
];

function frameEventChoice(draft: WidgetDraft): FrameEventChoice {
  if (!draft.frameShowHoliday) {
    return 'off';
  }
  return draft.holidayMode === 'pinned' ? 'pinned' : 'nearest';
}

function EditorPreviewSlot({ draft, children }: { draft: WidgetDraft; children: ReactNode }) {
  if (!isThemeColorChoice(draft.colorChoice)) {
    return children;
  }
  return (
    <ThemeProvider initialThemeId={draft.colorChoice} statusBar={false}>
      {children}
    </ThemeProvider>
  );
}

export function WidgetEditorScreen({ navigation, route }: Props) {
  const theme = useAppTheme();
  const studio = useWidgetStudio();
  const { session, ensure, patch, bindSaved } = useWidgetEditorSession();
  const timer = useServiceTimer({ tick: false });
  const timerUpcoming = useTimerUpcoming(timer.settings);

  const saved = route.params.savedId
    ? studio.settings.savedWidgets.find((widget) => widget.id === route.params.savedId)
    : undefined;
  const flexible =
    saved?.flexibleSizes ??
    route.params.flexible ??
    route.params.catalogId === 'holiday';
  const sessionKey = route.params.savedId
    ? `${route.params.catalogId}:${route.params.savedId}`
    : `${route.params.catalogId}:new:${flexible ? 'flex' : 'fixed'}`;
  const openedDraft = useMemo(() => {
    if (studio.isLoading) {
      return null;
    }
    if (saved) {
      return saved;
    }
    return defaultDraft(route.params.catalogId, flexible);
  }, [flexible, route.params.catalogId, saved, studio.isLoading]);

  useEffect(() => {
    if (!openedDraft) {
      return;
    }
    ensure(sessionKey, { ...openedDraft }, saved?.id ?? null);
  }, [ensure, openedDraft, saved?.id, sessionKey]);

  const draft = session?.key === sessionKey ? session.draft : openedDraft;
  const { events, holidays, pinOptions: upcomingPinOptions, isLoading: upcomingLoading } =
    timerUpcoming;
  const widgetUpcomingItem = useMemo(
    () => (draft ? resolveWidgetUpcomingItem(draft, events, holidays) : null),
    [draft, events, holidays],
  );
  const frameUpcoming = useMemo(
    () => (draft ? resolveFrameWidgetUpcoming(draft, events, holidays) : null),
    [draft, events, holidays],
  );
  const published =
    timer.isLoading && !timer.activeTimer ? readPublishedTimerView() : null;
  const activeTimer = timer.activeTimer ?? published?.activeTimer ?? null;
  const progress = timer.progress ?? published?.progress ?? null;
  const passedBreakdown = timer.passedBreakdown ?? published?.passedBreakdown ?? null;
  const remainingBreakdown = timer.remainingBreakdown ?? published?.remainingBreakdown ?? null;
  const hasTimerData = Boolean(activeTimer && progress && passedBreakdown && remainingBreakdown);
  const needsTimer = draft != null && draft.catalogId !== 'holiday';
  const needsUpcoming =
    draft != null &&
    (draft.catalogId === 'holiday' || (draft.catalogId === 'frame' && draft.frameShowHoliday));
  const previewReady =
    draft != null &&
    (!needsTimer || hasTimerData || !timer.isLoading) &&
    (!needsUpcoming || !upcomingLoading);
  const pinnedUpcomingRef =
    draft != null
      ? widgetDraftUpcomingPinnedRef(draft) ?? upcomingPinOptions[0]?.value ?? null
      : null;
  const maxWidth = useWindowDimensions().width - layout.screenPadding * 2;
  const title = WIDGET_CATALOG_LABELS[route.params.catalogId];

  const colorOptions = useMemo(
    () => [
      { value: 'app' as WidgetColorChoice, label: 'Выбрать цвет' },
      ...COLOR_THEMES.map((item) => ({
        value: item.id as WidgetColorChoice,
        label: item.name,
        swatch: item.colors.text.accent,
      })),
    ],
    [],
  );

  const previewSize = draft?.size ?? defaultWidgetSize(route.params.catalogId);

  if (!draft) {
    return (
      <View style={styles.root}>
        <ScreenBackground />
        <SafeAreaView style={styles.safe} edges={['top']}>
          <View style={styles.container}>
            <ScreenHeader title={title} onBack={() => navigation.goBack()} />
            <View style={styles.placeholder}>
              <WidgetPreviewPlaceholder size={previewSize} maxWidth={maxWidth} />
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const sizeChoices = widgetSizeChoices(draft.catalogId, draft.flexibleSizes);
  const unitOptions = widgetUnitOptions(draft.catalogId);
  const unitValue = draft.catalogId === 'stats' ? draft.statMode : draft.progressBarMode;

  return (
    <View style={styles.root}>
      <ScreenBackground />
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.container}>
          <ScreenHeader title={title} onBack={() => navigation.goBack()} />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {previewReady ? (
              <WidgetExample
                draft={draft}
                maxWidth={maxWidth}
                activeTimer={activeTimer}
                progress={progress}
                passedBreakdown={passedBreakdown}
                remainingBreakdown={remainingBreakdown}
                upcomingItem={needsUpcoming && upcomingLoading ? null : widgetUpcomingItem}
                frameUpcoming={draft.catalogId === 'frame' ? frameUpcoming : null}
                percentDecimalPlaces={timer.settings.percentDecimalPlaces}
              />
            ) : (
              <EditorPreviewSlot draft={draft}>
                <WidgetPreviewPlaceholder size={draft.size} maxWidth={maxWidth} />
              </EditorPreviewSlot>
            )}

            {sizeChoices.length > 1 ? (
              <SettingsSegmented
                label="Размер"
                value={draft.size}
                options={sizeChoices.map((value) => ({
                  value,
                  label: WIDGET_PREVIEW_SIZE_LABELS[value],
                }))}
                onChange={(size: WidgetPreviewSize) => patch({ size })}
                equalWidth
              />
            ) : null}

            {unitOptions ? (
              <SettingsSegmented
                label="Единицы счёта"
                value={unitValue}
                options={unitOptions}
                onChange={(next) => {
                  if (draft.catalogId === 'stats') {
                    patch({ statMode: next as StatCardMode });
                    return;
                  }
                  patch({ progressBarMode: next as ProgressBarMode });
                }}
                equalWidth
              />
            ) : null}

            {widgetShowsCenterDisplay(draft.catalogId) ? (
              <SettingsSegmented
                label="Показывать"
                value={draft.centerDisplay}
                options={[
                  { value: 'elapsed' as TimerCenterDisplay, label: 'Прошло' },
                  { value: 'remaining' as TimerCenterDisplay, label: 'Осталось' },
                ]}
                onChange={(centerDisplay) => patch({ centerDisplay })}
                equalWidth
              />
            ) : null}

            {draft.catalogId === 'frame' ? (
              <SettingsSegmented
                label="Событие на виджете"
                value={frameEventChoice(draft)}
                options={FRAME_EVENT_OPTIONS}
                onChange={(next) => {
                  if (next === 'off') {
                    patch({ frameShowHoliday: false });
                    return;
                  }
                  if (next === 'pinned' && !widgetDraftUpcomingPinnedRef(draft)) {
                    const first = upcomingPinOptions[0]?.value ?? null;
                    patch({
                      frameShowHoliday: true,
                      holidayMode: 'pinned',
                      widgetUpcomingPinnedRef: first,
                    });
                    return;
                  }
                  patch({ frameShowHoliday: true, holidayMode: next });
                }}
                equalWidth
              />
            ) : null}

            {draft.catalogId === 'holiday' ? (
              <SettingsSegmented
                label="Какое событие"
                value={draft.holidayMode}
                options={(Object.keys(WIDGET_HOLIDAY_MODE_LABELS) as WidgetHolidayMode[]).map(
                  (value) => ({
                    value,
                    label: WIDGET_HOLIDAY_MODE_LABELS[value],
                  }),
                )}
                onChange={(holidayMode) => {
                  if (holidayMode === 'pinned' && !widgetDraftUpcomingPinnedRef(draft)) {
                    const first = upcomingPinOptions[0]?.value ?? null;
                    patch({ holidayMode, widgetUpcomingPinnedRef: first });
                    return;
                  }
                  patch({ holidayMode });
                }}
                equalWidth
              />
            ) : null}

            {(draft.catalogId === 'holiday' ||
              (draft.catalogId === 'frame' && draft.frameShowHoliday)) &&
            draft.holidayMode === 'pinned' &&
            upcomingPinOptions.length > 0 &&
            pinnedUpcomingRef ? (
              <SettingsDropdown
                label="Закрепить"
                value={pinnedUpcomingRef}
                options={upcomingPinOptions}
                onChange={(widgetUpcomingPinnedRef: TimerUpcomingRef) =>
                  patch({ widgetUpcomingPinnedRef, holidayMode: 'pinned' })
                }
              />
            ) : null}

            <SettingsDropdown
              label=""
              value={draft.colorChoice}
              options={colorOptions}
              onChange={(colorChoice) => patch({ colorChoice })}
            />

            <Text style={[styles.or, { color: theme.text.secondary }]}>или</Text>

            <Pressable
              style={[
                styles.button,
                { borderColor: theme.overlay.border, backgroundColor: theme.overlay.fill },
              ]}
              onPress={() => navigation.navigate('WidgetBackground')}
              accessibilityRole="button"
              accessibilityLabel="Поставить фото"
            >
              <Text style={[styles.buttonText, { color: theme.text.primary }]}>Поставить фото</Text>
            </Pressable>

            <Pressable
              style={[
                styles.button,
                { borderColor: theme.overlay.border, backgroundColor: theme.overlay.fill },
              ]}
              onPress={() => {
                void studio
                  .saveWidget(draft, session?.savedId)
                  .then((id) => {
                    bindSaved(id);
                    Alert.alert('Сохранено', 'Виджет лежит в разделе «Свои виджеты».');
                  })
                  .catch(() => {
                    Alert.alert('Ошибка', 'Не получилось сохранить виджет');
                  });
              }}
              accessibilityRole="button"
              accessibilityLabel="Сохранить"
            >
              <Text style={[styles.buttonText, { color: theme.text.primary }]}>Сохранить</Text>
            </Pressable>

            <Pressable
              style={[
                styles.button,
                { borderColor: theme.overlay.border, backgroundColor: theme.overlay.fill },
              ]}
              onPress={() => void studio.pinWidget(draft)}
              accessibilityRole="button"
              accessibilityLabel="На рабочий стол"
            >
              <Text style={[styles.buttonText, { color: theme.text.primary }]}>На рабочий стол</Text>
            </Pressable>
          </ScrollView>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingBottom: 96,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: 24,
  },
  placeholder: {
    paddingHorizontal: layout.screenPadding,
  },
  or: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 8,
  },
  button: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 12,
  },
  buttonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
  },
});
