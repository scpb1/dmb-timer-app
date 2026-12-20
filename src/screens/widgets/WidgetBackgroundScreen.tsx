import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import type { StackScreenProps } from '@react-navigation/stack';
import * as ImagePicker from 'expo-image-picker';
import { ScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { PositionedCoverImage } from '@/components/common/PositionedCoverImage';
import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SettingsSlider } from '@/components/common/SettingsSlider';
import { BackgroundFocusEditor } from '@/components/timer/BackgroundFocusEditor';
import { useWidgetStudio } from '@/hooks/useWidgetStudio';
import { useWidgetEditorSession } from '@/screens/widgets/widgetEditorSession';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { WidgetsStackParamList } from '@/types/navigation';
import { DEFAULT_BACKGROUND_FOCUS } from '@/types/timer';
import { logger } from '@/utils/logger';
import { pickImageAssets } from '@/utils/pickImageAssets';
import { persistWidgetBackground, removeWidgetBackground } from '@/utils/widgetBackground';
import { widgetBackgroundUris, previewFrameSize } from '@/utils/widgetStudio';
import { loadWidgetInstanceStore, widgetInstanceUris } from '@/utils/widgetInstances';

type Props = StackScreenProps<WidgetsStackParamList, 'WidgetBackground'>;

export function WidgetBackgroundScreen({ navigation }: Props) {
  const theme = useAppTheme();
  const studio = useWidgetStudio();
  const { session, patch } = useWidgetEditorSession();
  const draft = session?.draft ?? null;
  const hasPhoto = Boolean(draft?.backgroundImageUri);
  const [isPicking, setIsPicking] = useState(false);
  const [focusEditorOpen, setFocusEditorOpen] = useState(false);
  const [focusEditorSession, setFocusEditorSession] = useState(0);
  const dimShared = useSharedValue(draft?.backgroundDim ?? 32);

  useEffect(() => {
    if (draft) {
      dimShared.value = draft.backgroundDim;
    }
  }, [dimShared, draft]);

  const previewScrimStyle = useAnimatedStyle(() => ({
    opacity: dimShared.value / 100,
  }));

  const frame = draft ? previewFrameSize(draft.size) : { width: 1, height: 1 };
  const previewWidth = useWindowDimensions().width - layout.screenPadding * 2;
  const previewHeight = Math.max(72, Math.round(previewWidth * (frame.height / frame.width)));
  const aspect = frame.width / frame.height;

  const openFocusEditor = () => {
    setFocusEditorSession((current) => current + 1);
    setFocusEditorOpen(true);
  };

  const dropUriIfUnused = async (uri: string | null) => {
    if (!uri || widgetBackgroundUris(studio.settings).includes(uri)) {
      return;
    }
    const instances = await loadWidgetInstanceStore();
    if (widgetInstanceUris(instances).includes(uri)) {
      return;
    }
    try {
      await removeWidgetBackground(uri);
    } catch (error) {
      logger.error('Не удалось удалить прежний фон виджета', error);
    }
  };

  const handlePickBackground = async () => {
    if (!draft) {
      return;
    }
    try {
      const assets = await pickImageAssets({
        source: 'library',
        deniedMessage: 'Разрешите доступ к галерее, чтобы выбрать фон',
        picker: {
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsMultipleSelection: false,
          quality: 0.85,
        },
      });
      const sourceUri = assets?.[0]?.uri ?? null;
      if (!sourceUri) {
        return;
      }

      setIsPicking(true);
      const savedUri = await persistWidgetBackground(sourceUri);
      const previous = draft.backgroundImageUri;
      patch({
        backgroundImageUri: savedUri,
        backgroundFocusX: DEFAULT_BACKGROUND_FOCUS,
        backgroundFocusY: DEFAULT_BACKGROUND_FOCUS,
      });
      openFocusEditor();
      await dropUriIfUnused(previous);
    } catch (error) {
      logger.error('Ошибка выбора фона виджета', error);
      Alert.alert('Не удалось установить фото', 'Попробуйте выбрать другое изображение');
    } finally {
      setIsPicking(false);
    }
  };

  const handleRemoveBackground = () => {
    if (!draft?.backgroundImageUri) {
      return;
    }
    const currentUri = draft.backgroundImageUri;
    Alert.alert('Убрать фото?', 'Вернуть обычный фон виджета?', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Убрать',
        style: 'destructive',
        onPress: () => {
          patch({
            backgroundImageUri: null,
            backgroundFocusX: DEFAULT_BACKGROUND_FOCUS,
            backgroundFocusY: DEFAULT_BACKGROUND_FOCUS,
          });
          void dropUriIfUnused(currentUri);
        },
      },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScreenBackground />
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScreenHeader title="Фон виджета" onBack={() => navigation.goBack()} />
        {draft ? (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={[
                styles.preview,
                {
                  width: previewWidth,
                  height: previewHeight,
                  backgroundColor: theme.overlay.fill,
                  borderColor: theme.overlay.border,
                },
              ]}
            >
              {hasPhoto && draft.backgroundImageUri ? (
                <>
                  <PositionedCoverImage
                    uri={draft.backgroundImageUri}
                    focusX={draft.backgroundFocusX}
                    focusY={draft.backgroundFocusY}
                    cached
                    style={styles.previewImage}
                  />
                  <Animated.View style={[styles.previewScrim, previewScrimStyle]} />
                </>
              ) : (
                <View style={styles.placeholder}>
                  <Feather name="image" size={30} color={theme.text.secondary} />
                  <Text style={[styles.placeholderText, { color: theme.text.secondary }]}>
                    Обычный фон
                  </Text>
                </View>
              )}
              {isPicking ? (
                <View style={styles.previewLoader}>
                  <ActivityIndicator color="#F2F0EC" />
                </View>
              ) : null}
            </View>

            {!hasPhoto ? (
              <Pressable
                style={[
                  styles.button,
                  { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                ]}
                onPress={() => void handlePickBackground()}
                disabled={isPicking}
                accessibilityRole="button"
              >
                <Feather name="image" size={18} color={theme.text.primary} />
                <Text style={[styles.buttonText, { color: theme.text.primary }]}>Выбрать</Text>
              </Pressable>
            ) : (
              <>
                <View style={styles.actionRow}>
                  <Pressable
                    style={[
                      styles.button,
                      styles.buttonFlex,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={() => void handlePickBackground()}
                    disabled={isPicking}
                    accessibilityRole="button"
                  >
                    <Feather name="image" size={18} color={theme.text.primary} />
                    <Text style={[styles.buttonText, { color: theme.text.primary }]}>Заменить</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.iconButton,
                      { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                    ]}
                    onPress={handleRemoveBackground}
                    disabled={isPicking}
                    accessibilityRole="button"
                    accessibilityLabel="Удалить фото"
                  >
                    <Feather name="trash-2" size={19} color={theme.text.secondary} />
                  </Pressable>
                </View>
                <Pressable
                  style={[
                    styles.button,
                    { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
                  ]}
                  onPress={openFocusEditor}
                  disabled={isPicking}
                  accessibilityRole="button"
                  accessibilityLabel="Сдвинуть кадр фото"
                >
                  <Feather name="move" size={18} color={theme.text.primary} />
                  <Text style={[styles.buttonText, { color: theme.text.primary }]}>
                    Сдвинуть кадр
                  </Text>
                </Pressable>
                <View style={styles.slider}>
                  <SettingsSlider
                    label="Затемнение"
                    value={draft.backgroundDim}
                    min={0}
                    max={80}
                    sharedValue={dimShared}
                    onCommit={(backgroundDim) => {
                      if (backgroundDim !== draft.backgroundDim) {
                        patch({ backgroundDim });
                      }
                    }}
                    formatValue={(value) => `${value}%`}
                  />
                </View>
              </>
            )}
          </ScrollView>
        ) : null}
      </SafeAreaView>
      <BackgroundFocusEditor
        key={focusEditorSession}
        visible={focusEditorOpen && Boolean(draft?.backgroundImageUri)}
        uri={draft?.backgroundImageUri ?? null}
        focusX={draft?.backgroundFocusX ?? DEFAULT_BACKGROUND_FOCUS}
        focusY={draft?.backgroundFocusY ?? DEFAULT_BACKGROUND_FOCUS}
        aspect={aspect}
        onCancel={() => setFocusEditorOpen(false)}
        onSave={(backgroundFocusX, backgroundFocusY) => {
          setFocusEditorOpen(false);
          patch({ backgroundFocusX, backgroundFocusY });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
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
    paddingTop: 8,
    paddingBottom: 24,
    alignItems: 'center',
  },
  preview: {
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    marginBottom: 16,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8, 8, 10, 1)',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  placeholderText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
  },
  previewLoader: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  actionRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 4,
    borderWidth: 1,
    marginBottom: 8,
  },
  buttonFlex: {
    flex: 1,
    alignSelf: 'auto',
    marginBottom: 0,
  },
  iconButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    borderWidth: 1,
  },
  buttonText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
  },
  slider: {
    alignSelf: 'stretch',
  },
});
