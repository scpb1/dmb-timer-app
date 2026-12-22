import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import type { StackScreenProps } from '@react-navigation/stack';

import {
  ColorThemeFollowAppSwatch,
  ColorThemeSwatchSections,
} from '@/components/common/ColorThemePicker';
import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SettingsDropdown } from '@/components/common/SettingsDropdown';
import { SettingsSegmented } from '@/components/common/SettingsSegmented';
import { WidgetExample } from '@/components/widgets/WidgetExample';
import { WidgetPreviewPlaceholder } from '@/components/widgets/WidgetPreview';
import { useScreenBottomFadeScroll } from '@/hooks/useScreenBottomFadeScroll';
import { readPublishedTimerView, useServiceTimer } from '@/hooks/useServiceTimer';
import { useTimerUpcoming } from '@/hooks/useTimerUpcoming';
import { useWidgetStudio } from '@/hooks/useWidgetStudio';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { WidgetsStackParamList } from '@/types/navigation';
import {
  DOT_GRID_CELL_SHAPE_OPTIONS,
  type DotGridCellShape,
  type ProgressBarMode,
  type StatCardMode,
  type TimerCenterDisplay,
} from '@/types/timer';
import {
  WIDGET_CATALOG_LABELS,
  WIDGET_HOLIDAY_MODE_LABELS,
  WIDGET_PREVIEW_SIZE_LABELS,
  type WidgetDraft,
  type WidgetHolidayMode,
  type WidgetPreviewSize,
} from '@/types/widgets';
import {
  catalogHasFlexibleSizes,
  defaultDraft,
  defaultWidgetSize,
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
import { dropWidgetBackgroundIfUnused } from '@/utils/widgetBackground';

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

export function WidgetEditorScreen({ navigation, route }: Props) {
  const { bindScrollView } = useScreenBottomFadeScroll();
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
    catalogHasFlexibleSizes(route.params.catalogId);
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
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const themeSwatchId =
    draft?.colorChoice && draft.colorChoice !== 'app' ? draft.colorChoice : '';
  const [pinning, setPinning] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    return () => {
      const current = sessionRef.current;
      if (current?.key === sessionKey) {
        void dropWidgetBackgroundIfUnused(current.draft.backgroundImageUri);
      }
    };
  }, [sessionKey]);
  const handleSave = () => {
    if (!draft) {
      return;
    }
    void studio
      .saveWidget(draft, session?.savedId)
      .then((id) => {
        bindSaved(id);
        Alert.alert('Сохранено', 'Виджет лежит в разделе «Свои виджеты».');
      })
      .catch(() => {
        Alert.alert('Ошибка', 'Не получилось сохранить виджет');
      });
  };
  const header = (
    <ScreenHeader
      title={title}
      onBack={() => navigation.goBack()}
      right={
        draft ? (
          <Pressable
            onPress={handleSave}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Сохранить"
          >
            <Feather name="check" size={24} color={theme.text.primary} />
          </Pressable>
        ) : null
      }
    />
  );

  const previewSize = draft?.size ?? defaultWidgetSize(route.params.catalogId);

  if (!draft) {
    return (
      <View style={styles.root}>
        <ScreenBackground />
        <SafeAreaView style={styles.safe} edges={['top']}>
          <View style={styles.container}>
            {header}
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
          {header}
          <ScrollView
            {...bindScrollView({
              style: styles.scroll,
              contentContainerStyle: styles.scrollContent,
              showsVerticalScrollIndicator: false,
              keyboardShouldPersistTaps: 'handled',
            })}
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
              <WidgetPreviewPlaceholder size={draft.size} maxWidth={maxWidth} />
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

            {draft.catalogId === 'dotGrid' ? (
              <SettingsSegmented
                label="Форма элементов сетки"
                value={draft.cellShape}
                options={DOT_GRID_CELL_SHAPE_OPTIONS}
                onChange={(cellShape: DotGridCellShape) => patch({ cellShape })}
                wrap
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

            <View>
              <View style={styles.linkRow}>
                <Pressable
                  style={[
                    styles.themeLink,
                    {
                      backgroundColor: theme.overlay.fill,
                      borderColor: colorMenuOpen ? theme.text.accent : theme.overlay.border,
                    },
                  ]}
                  onPress={() => setColorMenuOpen((open) => !open)}
                  accessibilityRole="button"
                  accessibilityLabel="Сменить тему виджета"
                >
                  <View style={styles.themeLinkText}>
                    <Text style={[styles.themeLinkTitle, { color: theme.text.primary }]}>
                      Сменить тему
                    </Text>
                    <Text style={[styles.themeLinkHint, { color: theme.text.secondary }]}>
                      Фон, плашки и текст
                    </Text>
                  </View>
                  <Feather
                    name={colorMenuOpen ? 'chevron-up' : 'chevron-down'}
                    size={22}
                    color={theme.text.secondary}
                  />
                </Pressable>

                <Pressable
                  style={[
                    styles.themeLink,
                    { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                  ]}
                  onPress={() => navigation.navigate('WidgetBackground', { sessionKey })}
                  accessibilityRole="button"
                  accessibilityLabel="Поставить фото"
                >
                  <View style={styles.themeLinkText}>
                    <Text style={[styles.themeLinkTitle, { color: theme.text.primary }]}>
                      Поставить фото
                    </Text>
                    <Text style={[styles.themeLinkHint, { color: theme.text.secondary }]}>
                      {draft.backgroundImageUri ? 'Фото на виджете' : 'Обычный фон'}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={22} color={theme.text.secondary} />
                </Pressable>
              </View>

              {colorMenuOpen ? (
                <ScrollView
                  style={[
                    styles.colorMenu,
                    { borderColor: theme.overlay.border, backgroundColor: theme.overlay.fill },
                  ]}
                  contentContainerStyle={styles.colorMenuContent}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  <Text style={[styles.colorMenuGroupTitle, { color: theme.text.secondary }]}>
                    Приложение
                  </Text>
                  <ColorThemeFollowAppSwatch
                    selected={draft.colorChoice === 'app'}
                    onPress={() => {
                      patch({ colorChoice: 'app' });
                      setColorMenuOpen(false);
                    }}
                  />
                  <ColorThemeSwatchSections
                    selectedId={themeSwatchId}
                    onSelect={(id) => {
                      patch({ colorChoice: id });
                      setColorMenuOpen(false);
                    }}
                  />
                </ScrollView>
              ) : null}
            </View>

            <Pressable
              style={[
                styles.button,
                { borderColor: theme.overlay.border, backgroundColor: theme.overlay.fill },
              ]}
              onPress={() => {
                if (pinning) {
                  return;
                }
                setPinning(true);
                void studio
                  .pinWidget(draft)
                  .catch(() => undefined)
                  .finally(() => setPinning(false));
              }}
              disabled={pinning}
              accessibilityRole="button"
              accessibilityLabel="На рабочий стол"
              accessibilityState={{ disabled: pinning, busy: pinning }}
            >
              {pinning ? (
                <ActivityIndicator color={theme.text.primary} />
              ) : (
                <Text style={[styles.buttonText, { color: theme.text.primary }]}>На рабочий стол</Text>
              )}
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
    paddingTop: 16,
    paddingBottom: 24,
  },
  placeholder: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 16,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 22,
  },
  themeLink: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 4,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  themeLinkText: {
    flex: 1,
    paddingRight: 8,
  },
  themeLinkTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  themeLinkHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    marginTop: 2,
  },
  colorMenu: {
    marginTop: 4,
    maxHeight: 420,
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
  },
  colorMenuContent: {
    paddingHorizontal: 10,
    paddingBottom: 12,
  },
  colorMenuGroupTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 4,
  },
  button: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    paddingHorizontal: 12,
  },
  buttonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
  },
});
