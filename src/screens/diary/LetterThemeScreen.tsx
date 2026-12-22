import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';

import { AnimatedButton } from '@/components/common/AnimatedButton';
import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SandboxModeBanner } from '@/components/common/SandboxModeBanner';
import { LetterThemePickerModal } from '@/components/diary/LetterThemePickerModal';
import { ThemeRandomizer } from '@/components/diary/ThemeRandomizer';
import { useDatabaseProfile } from '@/hooks/useDatabaseProfile';
import { pickPreferredTheme, pickRandomTheme, useLetterThemes } from '@/hooks/useDiary';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { LetterTheme } from '@/types/diary';
import type { DiaryStackParamList } from '@/types/navigation';
import { createDiaryId } from '@/utils/diaryContent';

interface LetterThemeScreenProps {
  navigation: StackNavigationProp<DiaryStackParamList, 'LetterTheme'>;
  route: RouteProp<DiaryStackParamList, 'LetterTheme'>;
}

export function LetterThemeScreen({ navigation, route }: LetterThemeScreenProps) {
  const themeColors = useAppTheme();
  const databaseProfile = useDatabaseProfile();
  const letterId = route.params?.letterId;
  const { isLoading, loadError, themes, usedThemeIds, unusedThemes, reload } = useLetterThemes(letterId);
  const [theme, setTheme] = useState<LetterTheme | null>(null);
  const [readyVisible, setReadyVisible] = useState(false);
  const [shouldSpin, setShouldSpin] = useState(true);
  const [runId, setRunId] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const spinning = shouldSpin && !readyVisible;

  const handleSettled = useCallback(() => {
    setReadyVisible(true);
  }, []);

  const applyTheme = useCallback((next: LetterTheme, spin: boolean) => {
    setTheme(next);
    setShouldSpin(spin);
    setReadyVisible(!spin);
    setRunId((value) => value + 1);
    setPickerOpen(false);
  }, []);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    if (theme && unusedThemes.some((item) => item.id === theme.id)) {
      return;
    }

    const next = pickPreferredTheme(unusedThemes);
    if (!next) {
      setTheme(null);
      setReadyVisible(false);
      return;
    }

    applyTheme(next, unusedThemes.length > 1);
  }, [applyTheme, isLoading, theme, unusedThemes]);

  const rerollTheme = () => {
    if (spinning) {
      return;
    }
    const next = pickRandomTheme(unusedThemes, theme?.id);
    if (next) {
      applyTheme(next, unusedThemes.length > 1);
    }
  };

  const openEditor = (themeId: string) => {
    navigation.replace('LetterEditor', {
      letterId: letterId ?? createDiaryId(),
      themeId,
      startFresh: true,
    });
  };

  return (
    <View style={styles.root}>
      <ScreenBackground />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenHeader
          title="Письмо"
          onBack={() => navigation.goBack()}
          right={
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => setPickerOpen(true)}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel="Найти тему"
              >
                <Feather name="search" size={20} color={themeColors.text.primary} />
              </Pressable>
              {unusedThemes.length > 0 ? (
                <Pressable
                  onPress={rerollTheme}
                  style={styles.iconButton}
                  disabled={spinning}
                  accessibilityRole="button"
                  accessibilityLabel="Другая тема"
                  accessibilityState={{ disabled: spinning }}
                >
                  <Feather
                    name="shuffle"
                    size={20}
                    color={themeColors.text.primary}
                    style={spinning ? styles.shuffleBusy : undefined}
                  />
                </Pressable>
              ) : null}
            </View>
          }
        />
        {databaseProfile === 'sandbox' ? (
          <View style={styles.bannerWrap}>
            <SandboxModeBanner />
          </View>
        ) : null}

        {isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={themeColors.text.primary} />
          </View>
        ) : loadError ? (
          <View style={styles.center}>
            <Text style={[styles.heading, { color: themeColors.text.primary }]}>Не удалось загрузить темы</Text>
            <AnimatedButton label="Повторить" onPress={() => void reload()} />
          </View>
        ) : unusedThemes.length === 0 && !theme ? (
          <View style={styles.center}>
            <Text style={[styles.heading, { color: themeColors.text.primary }]}>Ты уже написала письма по всем темам</Text>
            <Text style={[styles.emptyHint, { color: themeColors.text.secondary }]}>
              Можно найти тему в поиске или добавить свою.
            </Text>
            <View style={styles.emptyAction}>
              <AnimatedButton label="Найти или добавить тему" onPress={() => setPickerOpen(true)} />
            </View>
          </View>
        ) : (
          <View style={styles.body}>
            <Text style={[styles.heading, { color: themeColors.text.primary }]}>Тема письма:</Text>
            {theme ? (
              <ThemeRandomizer
                key={runId}
                pool={unusedThemes}
                winner={theme}
                spin={shouldSpin && unusedThemes.length > 1}
                textStyle={{ color: themeColors.text.primary }}
                onSettled={handleSettled}
              />
            ) : null}

            {readyVisible && theme ? (
              <Animated.View entering={FadeIn.duration(500)} style={styles.readyWrap}>
                <AnimatedButton label="Я готова" onPress={() => openEditor(theme.id)} />
              </Animated.View>
            ) : (
              <View style={styles.readyPlaceholder} />
            )}
          </View>
        )}
      </SafeAreaView>
      <LetterThemePickerModal
        visible={pickerOpen}
        themes={themes}
        usedThemeIds={usedThemeIds}
        onClose={() => setPickerOpen(false)}
        onSelect={(next) => applyTheme(next, false)}
        onCustomAdded={async (next) => {
          await reload();
          applyTheme(next, false);
        }}
      />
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shuffleBusy: {
    opacity: 0.35,
  },
  emptyAction: {
    width: '100%',
    marginTop: 20,
  },
  bannerWrap: {
    paddingHorizontal: layout.screenPadding,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 48,
  },
  heading: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 22,
    textAlign: 'center',
    marginBottom: 18,
  },
  readyWrap: {
    width: '100%',
    marginTop: 28,
  },
  readyPlaceholder: {
    height: 76,
    marginTop: 28,
  },
  emptyHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 22,
  },
});
