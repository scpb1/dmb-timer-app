import { useCallback } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import type { StackScreenProps } from '@react-navigation/stack';

import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ScreenPageTabs } from '@/components/common/ScreenPageTabs';
import { WidgetExample } from '@/components/widgets/WidgetExample';
import { WidgetLauncherGrid } from '@/components/widgets/WidgetLauncherGrid';
import { SegmentedControl } from '@/components/common/SegmentedControl';
import { useScreenBottomFadeScroll } from '@/hooks/useScreenBottomFadeScroll';
import { prefetchTimerUpcoming, useTimerUpcoming } from '@/hooks/useTimerUpcoming';
import { useWidgetStudio } from '@/hooks/useWidgetStudio';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { DEFAULT_TIMER_SETTINGS } from '@/types/timer';
import type { WidgetsStackParamList } from '@/types/navigation';
import {
  WIDGET_CATALOG_LABELS,
  WIDGET_FAMILY_LABELS,
  type WidgetCatalogId,
  type WidgetFamily,
} from '@/types/widgets';
import { catalogHasFlexibleSizes, defaultDraft } from '@/utils/widgetDraft';
import { resolveFrameWidgetUpcoming, resolveWidgetUpcomingItem } from '@/utils/widgetStudio';
import type { TimerUpcomingItem } from '@/utils/timerUpcoming';

const FAMILY_OPTIONS = (Object.keys(WIDGET_FAMILY_LABELS) as WidgetFamily[]).map((value) => ({
  value,
  label: WIDGET_FAMILY_LABELS[value],
}));

const CATALOG: Record<WidgetFamily, WidgetCatalogId[]> = {
  timer: ['circular', 'frame', 'linear', 'dotGrid'],
  holiday: ['holiday'],
  stats: ['stats', 'statsSolo'],
};

type Props = StackScreenProps<WidgetsStackParamList, 'WidgetsHome'>;

export function WidgetsScreen({ navigation }: Props) {
  const { bindScrollView } = useScreenBottomFadeScroll();
  const theme = useAppTheme();
  const studio = useWidgetStudio();
  const { events, holidays, reload: reloadUpcoming } = useTimerUpcoming(DEFAULT_TIMER_SETTINGS);
  const gridWidth = useWindowDimensions().width - layout.screenPadding * 2;

  useFocusEffect(
    useCallback(() => {
      prefetchTimerUpcoming();
      void reloadUpcoming();
    }, [reloadUpcoming]),
  );
  const items = CATALOG[studio.settings.family];

  const openCatalog = (catalogId: WidgetCatalogId) => {
    const flexible =
      catalogHasFlexibleSizes(catalogId) ||
      (catalogId === 'stats' && studio.settings.flexibleStats);
    navigation.navigate('WidgetEditor', {
      catalogId,
      flexible: flexible || undefined,
    });
  };

  const catalogGridItems = items.map((catalogId) => {
    const draft = defaultDraft(catalogId, false);
    const title = WIDGET_CATALOG_LABELS[catalogId];
    return {
      key: catalogId,
      size: draft.size,
      node: (
        <CatalogCard
          title={title}
          draft={draft}
          gridWidth={gridWidth}
          flexibleLabel={
            catalogHasFlexibleSizes(catalogId) ||
            (catalogId === 'stats' && studio.settings.flexibleStats)
          }
          onPress={() => openCatalog(catalogId)}
        />
      ),
    };
  });

  const savedGridItems = studio.settings.savedWidgets.map((widget) => {
    return {
      key: widget.id,
      size: widget.size,
      node: (
        <CatalogCard
          title={widget.name}
          draft={widget}
          gridWidth={gridWidth}
          upcomingItem={
            widget.catalogId === 'holiday'
              ? resolveWidgetUpcomingItem(widget, events, holidays)
              : null
          }
          frameUpcoming={
            widget.catalogId === 'frame'
              ? resolveFrameWidgetUpcoming(widget, events, holidays)
              : null
          }
          flexibleLabel={false}
          onPress={() =>
            navigation.navigate('WidgetEditor', {
              catalogId: widget.catalogId,
              savedId: widget.id,
            })
          }
          onDelete={() => {
            Alert.alert('Убрать виджет?', 'Он пропадёт из своих виджетов.', [
              { text: 'Отмена', style: 'cancel' },
              {
                text: 'Убрать',
                style: 'destructive',
                onPress: () => void studio.deleteSavedWidget(widget.id),
              },
            ]);
          }}
        />
      ),
    };
  });

  return (
    <View style={styles.root}>
      <ScreenBackground />
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.container}>
          <ScreenHeader title="Виджеты" />
          <ScreenPageTabs>
            <SegmentedControl
              options={FAMILY_OPTIONS}
              value={studio.settings.family}
              onChange={(family) => void studio.setFamily(family)}
            />
          </ScreenPageTabs>
          {studio.isLoading ? (
            <View style={styles.loader}>
              <ActivityIndicator color={theme.text.primary} />
            </View>
          ) : (
            <ScrollView
              {...bindScrollView({
                style: styles.scroll,
                contentContainerStyle: styles.scrollContent,
                showsVerticalScrollIndicator: false,
              })}
            >
              <WidgetLauncherGrid gridWidth={gridWidth} items={catalogGridItems} />

              {savedGridItems.length > 0 ? (
                <View style={styles.savedBlock}>
                  <Text style={[styles.savedTitle, { color: theme.text.secondary }]}>
                    Свои виджеты
                  </Text>
                  <WidgetLauncherGrid gridWidth={gridWidth} items={savedGridItems} />
                </View>
              ) : null}
            </ScrollView>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

function CatalogCard({
  title,
  draft,
  gridWidth,
  flexibleLabel,
  upcomingItem,
  frameUpcoming,
  onPress,
  onDelete,
}: {
  title: string;
  draft: ReturnType<typeof defaultDraft>;
  gridWidth: number;
  flexibleLabel: boolean;
  upcomingItem?: TimerUpcomingItem | null;
  frameUpcoming?: TimerUpcomingItem | null;
  onPress: () => void;
  onDelete?: () => void;
}) {
  const theme = useAppTheme();

  return (
    <View style={styles.card}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>
        <WidgetExample
          draft={draft}
          maxWidth={gridWidth}
          catalogPreview
          upcomingItem={upcomingItem}
          frameUpcoming={frameUpcoming}
        />
        <Text style={[styles.cardTitle, { color: theme.text.primary }]} numberOfLines={2}>
          {title}
        </Text>
      </Pressable>
      {flexibleLabel ? (
        <View
          style={[
            styles.flexibleLabel,
            {
              backgroundColor: theme.background.start,
              borderColor: theme.overlay.border,
            },
          ]}
          pointerEvents="none"
        >
          <Text style={[styles.flexibleLabelText, { color: theme.text.primary }]}>
            Разные размеры
          </Text>
        </View>
      ) : null}
      {onDelete ? (
        <Pressable
          style={styles.delete}
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Убрать ${title}`}
        >
          <Feather name="trash-2" size={16} color={theme.text.secondary} />
        </Pressable>
      ) : null}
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
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: 24,
    gap: 22,
  },
  card: {
    width: '100%',
    alignItems: 'stretch',
  },
  cardTitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 4,
    minHeight: 34,
  },
  flexibleLabel: {
    position: 'absolute',
    top: 4,
    right: 4,
    zIndex: 2,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  flexibleLabelText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 10,
  },
  savedBlock: {
    gap: 12,
    marginTop: 8,
  },
  savedTitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  delete: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});