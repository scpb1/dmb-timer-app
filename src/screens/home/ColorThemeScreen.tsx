import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { StackScreenProps } from '@react-navigation/stack';

import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ColorThemePicker } from '@/components/common/ColorThemePicker';
import { ColorThemePreview } from '@/components/common/ColorThemePreview';
import type { HomeStackParamList } from '@/types/navigation';
import { layout } from '@/theme';

type Props = StackScreenProps<HomeStackParamList, 'ColorThemes'>;

export function ColorThemeScreen({ navigation }: Props) {
  return (
    <View style={styles.root}>
      <ScreenBackground />
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ScreenHeader title="Тема приложения" onBack={() => navigation.goBack()} />

        <View style={styles.content}>
          <ColorThemePreview />
          <ColorThemePicker />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: layout.screenPadding,
    paddingTop: 8,
    paddingBottom: 24,
  },
});
