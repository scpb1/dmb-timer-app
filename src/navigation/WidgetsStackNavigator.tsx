import { createStackNavigator } from '@react-navigation/stack';

import { WidgetStudioProvider } from '@/hooks/useWidgetStudio';
import { TabErrorBoundary } from '@/navigation/TabErrorBoundary';
import { WidgetBackgroundScreen } from '@/screens/widgets/WidgetBackgroundScreen';
import { WidgetEditorScreen } from '@/screens/widgets/WidgetEditorScreen';
import { WidgetEditorSessionProvider } from '@/screens/widgets/widgetEditorSession';
import { WidgetsScreen } from '@/screens/widgets/WidgetsScreen';
import type { WidgetsStackParamList } from '@/types/navigation';

const Stack = createStackNavigator<WidgetsStackParamList>();

export function WidgetsStackNavigator() {
  return (
    <TabErrorBoundary>
      <WidgetStudioProvider>
        <WidgetEditorSessionProvider>
          <Stack.Navigator
            initialRouteName="WidgetsHome"
            screenOptions={{
              headerShown: false,
              animationEnabled: true,
              cardStyle: { backgroundColor: 'transparent' },
            }}
          >
            <Stack.Screen name="WidgetsHome" component={WidgetsScreen} />
            <Stack.Screen name="WidgetEditor" component={WidgetEditorScreen} />
            <Stack.Screen name="WidgetBackground" component={WidgetBackgroundScreen} />
          </Stack.Navigator>
        </WidgetEditorSessionProvider>
      </WidgetStudioProvider>
    </TabErrorBoundary>
  );
}
