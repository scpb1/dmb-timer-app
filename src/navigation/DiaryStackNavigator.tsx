import { createStackNavigator } from '@react-navigation/stack';

import { TabErrorBoundary } from '@/navigation/TabErrorBoundary';
import { DiaryHomeScreen } from '@/screens/diary/DiaryHomeScreen';
import { LetterDiaryScreen } from '@/screens/diary/LetterDiaryScreen';
import { LetterThemeScreen } from '@/screens/diary/LetterThemeScreen';
import { PersonalDiaryScreen } from '@/screens/diary/PersonalDiaryScreen';
import { SettingsScreen } from '@/screens/diary/SettingsScreen';
import type { DiaryStackParamList } from '@/types/navigation';

const Stack = createStackNavigator<DiaryStackParamList>();

export function DiaryStackNavigator() {
  return (
    <TabErrorBoundary>
      <Stack.Navigator
        initialRouteName="DiaryHome"
        screenOptions={{
          headerShown: false,
          animationEnabled: true,
          cardStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Stack.Screen name="DiaryHome" component={DiaryHomeScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="PersonalDiary" component={PersonalDiaryScreen} />
        <Stack.Screen name="LetterTheme" component={LetterThemeScreen} />
        <Stack.Screen name="LetterEditor" component={LetterDiaryScreen} />
      </Stack.Navigator>
    </TabErrorBoundary>
  );
}