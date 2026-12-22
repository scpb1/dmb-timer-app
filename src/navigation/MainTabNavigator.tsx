import { Linking, StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { ScreenBackground } from '@/components/common/ScreenBackground';
import { FEATURES, TELEGRAM_CHANNEL_TITLE, TELEGRAM_CHANNEL_URL } from '@/constants';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { MainTabParamList } from '@/types/navigation';
import { PlaceholderScreen } from '@/screens/common/PlaceholderScreen';
import { TrackersScreen } from '@/screens/trackers/TrackersScreen';
import { EventsScreen } from '@/screens/events/EventsScreen';
import { WidgetsStackNavigator } from './WidgetsStackNavigator';
import { MedalCelebration } from '@/components/rituals/MedalCelebration';
import { ParcelsScreen } from '@/screens/parcels/ParcelsScreen';
import { CentimeterScreen } from '@/screens/rituals/CentimeterScreen';
import { MedalsScreen } from '@/screens/rituals/MedalsScreen';
import { PackScreen } from '@/screens/rituals/PackScreen';
import { SupportScreen } from '@/screens/support/SupportScreen';
import { openRitualTab } from '@/navigation/ritualTabBridge';
import { DiaryStackNavigator } from './DiaryStackNavigator';
import { HomeStackNavigator } from './HomeStackNavigator';
import { ScreenContentBottomFade } from '@/components/common/ScreenContentBottomFade';
import { ScreenBottomFadeRouteReset } from '@/navigation/ScreenBottomFadeRouteReset';
import { isContentBottomFadeVisible } from '@/navigation/tabChrome';
import { CustomTabBar } from './CustomTabBar';
import { TabErrorBoundary } from './TabErrorBoundary';

const Tab = createBottomTabNavigator<MainTabParamList>();

function DiaryPlaceholderMessage() {
  const theme = useAppTheme();

  return (
    <Text style={[styles.diaryMessage, { color: theme.text.secondary }]}>
      Раздел ещё собираем. Если есть идеи, напишите нам в тгк{' '}
      <Text
        style={[styles.diaryLink, { color: theme.text.accent }]}
        onPress={() => void Linking.openURL(TELEGRAM_CHANNEL_URL)}
        accessibilityRole="link"
        accessibilityLabel={`Telegram-канал ${TELEGRAM_CHANNEL_TITLE}`}
      >
        {TELEGRAM_CHANNEL_TITLE}
      </Text>
    </Text>
  );
}

interface MainTabNavigatorProps {
  onResetToOnboarding: () => void;
}

export function MainTabNavigator({ onResetToOnboarding }: MainTabNavigatorProps) {
  return (
    <View style={styles.shell}>
      <ScreenBackground />
      <Tab.Navigator
        initialRouteName="Home"
        backBehavior="history"
        tabBar={(props) => (
          <View style={styles.tabChromeLayer} pointerEvents="box-none">
            <ScreenBottomFadeRouteReset tabState={props.state} />
            <ScreenContentBottomFade visible={isContentBottomFadeVisible(props.state)} />
            <CustomTabBar {...props} />
          </View>
        )}
        sceneContainerStyle={{ backgroundColor: 'transparent' }}
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            position: 'absolute',
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
          },
        }}
      >
        <Tab.Screen name="Events">
          {() => (
            <TabErrorBoundary>
              <EventsScreen />
            </TabErrorBoundary>
          )}
        </Tab.Screen>
        <Tab.Screen name="Home">
          {() => <HomeStackNavigator onResetToOnboarding={onResetToOnboarding} />}
        </Tab.Screen>
        <Tab.Screen name="Diary">
          {() =>
            FEATURES.diaryPlaceholder ? (
              <PlaceholderScreen
                title="Дневник"
                eyebrow="В разработке"
                message={<DiaryPlaceholderMessage />}
              />
            ) : (
              <DiaryStackNavigator />
            )
          }
        </Tab.Screen>
        {FEATURES.showParcelsTab ? (
          <Tab.Screen name="Parcels">
            {() => (
              <TabErrorBoundary>
                <ParcelsScreen />
              </TabErrorBoundary>
            )}
          </Tab.Screen>
        ) : null}
        {FEATURES.showSupportTab ? (
          <Tab.Screen name="Support">
            {() => (
              <TabErrorBoundary>
                <SupportScreen />
              </TabErrorBoundary>
            )}
          </Tab.Screen>
        ) : null}
        {FEATURES.showTrackersTab ? (
          <Tab.Screen name="Trackers">
            {() => (
              <TabErrorBoundary>
                <TrackersScreen />
              </TabErrorBoundary>
            )}
          </Tab.Screen>
        ) : null}
        <Tab.Screen name="Widgets">
          {() => <WidgetsStackNavigator />}
        </Tab.Screen>
        {FEATURES.showShopTab ? (
          <Tab.Screen name="Shop">
            {() => (
              <PlaceholderScreen
                title="Магазин"
                eyebrow="В разработке"
                message="Раздел ещё собираем. Открыты для сотрудничества — если хотите, чтобы здесь были Ваши товары, относящиеся к службе, напишите нам."
              />
            )}
          </Tab.Screen>
        ) : null}
        {FEATURES.showCentimeterTab ? (
          <Tab.Screen name="Centimeter">
            {() => (
              <TabErrorBoundary>
                <CentimeterScreen />
              </TabErrorBoundary>
            )}
          </Tab.Screen>
        ) : null}
        {FEATURES.showPackTab ? (
          <Tab.Screen name="Pack">
            {() => (
              <TabErrorBoundary>
                <PackScreen />
              </TabErrorBoundary>
            )}
          </Tab.Screen>
        ) : null}
        {FEATURES.showMedalsTab ? (
          <Tab.Screen name="Medals">
            {() => (
              <TabErrorBoundary>
                <MedalsScreen />
              </TabErrorBoundary>
            )}
          </Tab.Screen>
        ) : null}
      </Tab.Navigator>
      {FEATURES.showMedalsTab ? (
        <MedalCelebration onOpenMedals={() => openRitualTab('Medals')} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
  },
  tabChromeLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  diaryMessage: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  diaryLink: {
    fontFamily: typography.fontFamily.sansBold,
    textDecorationLine: 'underline',
  },
});
