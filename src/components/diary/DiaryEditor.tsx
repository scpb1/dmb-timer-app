import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import {
  ContextMenu,
  contextMenuAnchor,
  type ContextMenuAnchor,
} from '@/components/common/ContextMenu';
import { SandboxModeBanner } from '@/components/common/SandboxModeBanner';
import { ScreenBackground } from '@/components/common/ScreenBackground';
import { DiaryBlockRow, clearDiaryBlockHandlers, diaryBlockActions } from '@/components/diary/DiaryBlockRow';
import { DiaryDateButton } from '@/components/diary/DiaryDateButton';
import { DiaryToolbar } from '@/components/diary/DiaryToolbar';
import { opaqueOn } from '@/components/diary/envelopeArt';
import { CHROME_FADE_MS, SealLetterAnimation, type SealPaperFrame } from '@/components/diary/SealLetterAnimation';
import { SealLetterConfirmModal } from '@/components/diary/SealLetterConfirmModal';
import { MoodIcon } from '@/components/trackers/MoodIcon';
import { useDatabaseProfile } from '@/hooks/useDatabaseProfile';
import {
  persistDiaryPhoto,
  readImageSize,
  removeDiaryPhotoIfOwned,
  useDiaryEntry,
} from '@/hooks/useDiary';
import { TRACKER_MOODS, type TrackerMood } from '@/types/trackers';
import { extractDiaryTagsFromDocument } from '@/utils/diaryMeta';
import { registerDiaryEditorFlush, touchDiarySession } from '@/services/diarySession';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { DiaryBlock, DiaryDocument, DiaryKind, DiaryListKind, DiaryTextStyle } from '@/types/diary';
import { DEFAULT_DIARY_TEXT_STYLE } from '@/types/diary';
import {
  applyStyleToRange,
  cloneStyle,
  collectDiaryImageUris,
  createEmptyDocument,
  createImageBlock,
  decideDiaryPersist,
  documentsEqual,
  isDocumentBlank,
  dropIndexForY,
  insertImageAtCursor,
  moveBlock,
  paragraphListKind,
  paragraphListMarker,
  parseDateStamp,
  removeBlock,
  styleAtOffset,
  toggleParagraphList,
} from '@/utils/diaryContent';
import { logger } from '@/utils/logger';
import { pickImageAssets } from '@/utils/pickImageAssets';

interface DiaryEditorProps {
  kind: DiaryKind;
  date: string;
  entryId?: string;
  onDateChange?: (nextDate: string) => void;
  themeId?: string;
  themeTitle?: string;
  startFresh?: boolean;
  extraHeaderAction?: ReactNode;
  hideDate?: boolean;
  readOnly?: boolean;
  /** Счёт на дату листа: «N ддд», «дембель», «N ддп» или «N дпд». */
  countLabel?: string | null;
}

interface Selection {
  start: number;
  end: number;
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const WIDE_BREAKPOINT = 768;
const PAPER_MAX_WIDTH = 800;

/** Общий лист дневника: текст, фото, форматирование, сохранение */
export function DiaryEditor({
  kind,
  date,
  entryId,
  onDateChange,
  themeId,
  themeTitle,
  startFresh = false,
  extraHeaderAction,
  hideDate = false,
  readOnly = false,
  countLabel = null,
}: DiaryEditorProps) {
  const navigation = useNavigation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isWide = windowWidth >= WIDE_BREAKPOINT;
  const databaseProfile = useDatabaseProfile();
  const { isLoading, loadError, entry, reload, save, seal } = useDiaryEntry(kind, date, entryId);

  const [baseline, setBaseline] = useState(() => createEmptyDocument());
  const [blocks, setBlocks] = useState<DiaryBlock[]>(() => baseline.blocks);
  const [typingStyle, setTypingStyle] = useState<DiaryTextStyle>(cloneStyle(DEFAULT_DIARY_TEXT_STYLE));
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>({ start: 0, end: 0 });
  const [workSize, setWorkSize] = useState({ width: 0, height: 0 });
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [dragging, setDragging] = useState(false);
  const [isEditing, setIsEditing] = useState(!readOnly);
  const [moods, setMoods] = useState<TrackerMood[]>([]);
  const [baselineMoods, setBaselineMoods] = useState<TrackerMood[]>([]);
  const moodsRef = useRef(moods);
  moodsRef.current = moods;
  const baselineMoodsRef = useRef(baselineMoods);
  baselineMoodsRef.current = baselineMoods;
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [menuOpen, setMenuOpen] = useState<'mood' | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<ContextMenuAnchor | null>(null);
  const [confirmingSeal, setConfirmingSeal] = useState(false);
  const [sealing, setSealing] = useState(false);
  const [paperFrame, setPaperFrame] = useState<SealPaperFrame | null>(null);
  const [sealBlocks, setSealBlocks] = useState<DiaryBlock[]>([]);
  const chromeOpacity = useSharedValue(1);
  const chromeStyle = useAnimatedStyle(() => ({ opacity: chromeOpacity.value }));
  const rootRef = useRef<View>(null);
  const paperRef = useRef<View>(null);
  const sealingRef = useRef(false);
  sealingRef.current = sealing;
  const keyboardHeightRef = useRef(0);

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;
  const layoutsRef = useRef<Record<string, { y: number; height: number }>>({});
  const inputRefs = useRef<Record<string, TextInput | null>>({});
  const skipGuardRef = useRef(false);
  const pendingDeletesRef = useRef<Set<string>>(new Set());
  const loadErrorRef = useRef(loadError);
  loadErrorRef.current = loadError;

  const documentDirty = useMemo(
    () => !documentsEqual({ version: 1, blocks }, baseline),
    [blocks, baseline],
  );
  const metaDirty = moods.join('\0') !== baselineMoods.join('\0');
  const dirty = documentDirty || metaDirty;
  const selectedMood = moods[0];

  const paperPadX = isWide ? 28 : 12;
  const paperPadTop = isWide ? 24 : 12;
  const pinToolbarToKeyboard = !isWide && keyboardHeight > 0;
  const paperColor = opaqueOn(theme.overlay.fill, theme.background.start);

  const markActivity = () => {
    if (kind === 'personal') {
      touchDiarySession();
    }
  };

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) => {
      keyboardHeightRef.current = event.endCoordinates.height;
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (!startFresh) {
      return;
    }

    const empty = createEmptyDocument();
    setBlocks(empty.blocks);
    setBaseline(empty);
    setFocusedBlockId(empty.blocks[0]?.id ?? null);
    setSelectedImageId(null);
    setIsEditing(!readOnly);
    setMoods([]);
    setBaselineMoods([]);
    pendingDeletesRef.current = new Set();
  }, [date, entryId, readOnly, startFresh]);

  const pageMatches = entryId
    ? !entry || entry.id === entryId
    : !entry || (entry.entryDate === date && entry.kind === kind);

  useEffect(() => {
    if (startFresh || isLoading || loadError || !pageMatches) {
      return;
    }

    const document = entry?.document ?? createEmptyDocument();
    setBlocks(document.blocks);
    setBaseline(document);
    setMoods(entry?.moods ?? []);
    setBaselineMoods(entry?.moods ?? []);
    setFocusedBlockId(document.blocks.find((block) => block.type === 'paragraph')?.id ?? null);
    setSelectedImageId(null);
    setIsEditing(!readOnly);
    pendingDeletesRef.current = new Set();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- document меняется при save
  }, [date, kind, entryId, startFresh, isLoading, loadError, pageMatches, entry?.id, readOnly]);

  const flushPendingPhotoDeletes = async (snapshot: DiaryDocument) => {
    const kept = new Set(collectDiaryImageUris(snapshot));
    const pending = [...pendingDeletesRef.current];
    pendingDeletesRef.current.clear();
    for (const uri of pending) {
      if (!kept.has(uri)) {
        await removeDiaryPhotoIfOwned(uri);
      }
    }
  };

  const persist = useCallback(async (exitEditing = false): Promise<boolean> => {
    if (readOnly) {
      return true;
    }
    if (loadErrorRef.current) {
      return false;
    }
    if (entry?.sealed) {
      return false;
    }
    if (entryId && entry && entry.id !== entryId) {
      return false;
    }
    if (!entryId && entry && (entry.entryDate !== date || entry.kind !== kind)) {
      return false;
    }

    const snapshot: DiaryDocument = { version: 1, blocks: blocksRef.current };
    const existingDocument = entry?.document ?? baselineRef.current;
    const currentlyDirty =
      !documentsEqual(snapshot, baselineRef.current) ||
      moodsRef.current.join('\0') !== baselineMoodsRef.current.join('\0');
    const decision = decideDiaryPersist({
      next: snapshot,
      existing: existingDocument,
      startFresh,
      exitEditing,
      dirty: currentlyDirty,
    });

    if (decision === 'skip') {
      if (exitEditing) {
        setSelectedImageId(null);
      }
      return true;
    }

    const writeSnapshot = async (document: DiaryDocument, leaveEditing: boolean): Promise<boolean> => {
      setIsSaving(true);
      setSaveStatus('saving');
      const ok = await save(document, {
        themeId,
        tags: kind === 'personal' ? extractDiaryTagsFromDocument(document) : [],
        moods: kind === 'personal' ? moodsRef.current : [],
      });
      setIsSaving(false);
      if (!ok) {
        setSaveStatus('error');
        Alert.alert('Не удалось сохранить', 'Попробуйте ещё раз');
        return false;
      }

      setBaseline(document);
      setBaselineMoods(moodsRef.current);
      setSaveStatus('saved');
      await flushPendingPhotoDeletes(document);
      const stillDirty = !documentsEqual({ version: 1, blocks: blocksRef.current }, document);
      if (leaveEditing && !stillDirty) {
        setSelectedImageId(null);
      }
      if (stillDirty) {
        return persistRef.current(leaveEditing);
      }
      return true;
    };

    if (decision === 'confirm-clear') {
      return await new Promise<boolean>((resolve) => {
        Alert.alert('Страница пустая', 'Очистить сохранённый текст?', [
          { text: 'Отмена', style: 'cancel', onPress: () => resolve(false) },
          {
            text: 'Очистить',
            style: 'destructive',
            onPress: () => {
              void writeSnapshot(snapshot, true).then(resolve);
            },
          },
        ]);
      });
    }

    return writeSnapshot(snapshot, exitEditing);
  }, [date, entry, entryId, kind, readOnly, save, startFresh, themeId]);

  const persistRef = useRef(persist);
  persistRef.current = persist;

  useEffect(() => {
    registerDiaryEditorFlush(() => persistRef.current(false));
    return () => {
      registerDiaryEditorFlush(null);
      clearDiaryBlockHandlers();
    };
  }, []);

  useEffect(() => {
    if (!isEditing || !dirty || isSaving || !pageMatches || loadError) {
      return;
    }

    const timer = setTimeout(() => {
      void persistRef.current(false);
    }, 700);

    return () => clearTimeout(timer);
  }, [blocks, dirty, isEditing, isSaving, loadError, pageMatches]);

  useEffect(() => {
    if (!sealing) {
      return;
    }
    chromeOpacity.value = withTiming(0, { duration: CHROME_FADE_MS, easing: Easing.out(Easing.cubic) });
  }, [chromeOpacity, sealing]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (sealingRef.current) {
        event.preventDefault();
        return;
      }
      if (!dirty || skipGuardRef.current || event.data.action.type === 'REPLACE') {
        return;
      }

      event.preventDefault();
      void persistRef.current(false).then((ok) => {
        if (!ok) {
          return;
        }
        skipGuardRef.current = true;
        navigation.dispatch(event.data.action);
      });
    });

    return unsubscribe;
  }, [dirty, navigation]);

  const handleFormatChange = (patch: Partial<DiaryTextStyle>) => {
    markActivity();
    const nextStyle = { ...typingStyle, ...patch };
    setTypingStyle(nextStyle);

    const focused = blocksRef.current.find((block) => block.id === focusedBlockId);
    if (!focused || focused.type !== 'paragraph' || selection.start === selection.end) {
      return;
    }

    const nextSpans = applyStyleToRange(focused.spans, selection.start, selection.end, patch);
    setBlocks((current) =>
      current.map((block) =>
        block.id === focused.id && block.type === 'paragraph' ? { ...block, spans: nextSpans } : block,
      ),
    );
  };

  const handleParagraphSelection = (blockId: string, start: number, end: number) => {
    setSelectedImageId(null);
    setSelection({ start, end });
    const block = blocksRef.current.find((item) => item.id === blockId);
    if (block?.type === 'paragraph') {
      setTypingStyle(styleAtOffset(block.spans, start));
    }
  };

  const handleToggleList = (kind: DiaryListKind) => {
    markActivity();
    const focused =
      blocksRef.current.find((block) => block.id === focusedBlockId && block.type === 'paragraph') ??
      blocksRef.current.find((block) => block.type === 'paragraph');
    if (!focused || focused.type !== 'paragraph') {
      return;
    }

    setBlocks(toggleParagraphList(blocksRef.current, focused.id, kind));
    setFocusedBlockId(focused.id);
  };

  const requestDateChange = (next: Date) => {
    if (!onDateChange) {
      return;
    }
    const nextDate = format(next, 'yyyy-MM-dd');
    if (nextDate === date) {
      return;
    }

    const apply = () => onDateChange(nextDate);

    if (!dirty) {
      apply();
      return;
    }

    void persist(false).then((ok) => {
      if (ok) {
        apply();
      }
    });
  };

  const insertPickedPhoto = async (uri: string) => {
    try {
      const savedUri = await persistDiaryPhoto(uri);
      const size = await readImageSize(savedUri);
      const image = createImageBlock(savedUri, size.width / Math.max(1, size.height));
      const focusedIndex = blocksRef.current.findIndex((block) => block.id === focusedBlockId);
      const next = insertImageAtCursor(
        blocksRef.current,
        focusedIndex >= 0 ? focusedIndex : null,
        image,
        typingStyle,
      );
      setBlocks(next);
      setSelectedImageId(image.id);
      markActivity();

      const imageIndex = next.findIndex((block) => block.id === image.id);
      const after = next[imageIndex + 1];
      if (after?.type === 'paragraph') {
        setFocusedBlockId(after.id);
        requestAnimationFrame(() => inputRefs.current[after.id]?.focus());
      }
    } catch (error) {
      logger.error('Ошибка вставки фото в дневник', error);
      Alert.alert('Не удалось добавить фото', 'Попробуйте выбрать другое изображение');
    }
  };

  const pickFromLibrary = async () => {
    try {
      const assets = await pickImageAssets({
        source: 'library',
        deniedMessage: 'Разрешите доступ к галерее',
        picker: {
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.85,
          allowsMultipleSelection: false,
        },
      });
      const uri = assets?.[0]?.uri;
      if (uri) {
        await insertPickedPhoto(uri);
      }
    } catch (error) {
      logger.error('Ошибка выбора фото из галереи', error);
      Alert.alert('Не удалось добавить фото', 'Попробуйте выбрать другое изображение');
    }
  };

  const pickFromCamera = async () => {
    try {
      const assets = await pickImageAssets({
        source: 'camera',
        deniedMessage: 'Разрешите доступ к камере',
        picker: {
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.85,
        },
      });
      const uri = assets?.[0]?.uri;
      if (uri) {
        await insertPickedPhoto(uri);
      }
    } catch (error) {
      logger.error('Ошибка съёмки фото для дневника', error);
      Alert.alert('Не удалось добавить фото', 'Попробуйте выбрать другое изображение');
    }
  };

  const startSealAnimation = useCallback(() => {
    const paper = paperRef.current;
    const root = rootRef.current;
    if (!paper || !root) {
      sealingRef.current = false;
      navigation.goBack();
      return;
    }

    paper.measureInWindow((px, py, width, height) => {
      root.measureInWindow((rx, ry) => {
        setPaperFrame({
          x: px - rx,
          y: py - ry,
          width,
          height,
        });
        setSealing(true);
      });
    });
  }, [navigation]);

  const confirmSeal = useCallback(() => {
    setConfirmingSeal(false);
    Keyboard.dismiss();
    Object.values(inputRefs.current).forEach((ref) => ref?.blur());
    setIsEditing(false);
    setSelectedImageId(null);
    setFocusedBlockId(null);

    void persistRef.current(false).then(async (ok) => {
      if (!ok) {
        setIsEditing(true);
        return;
      }
      const sealed = await seal();
      if (!sealed) {
        Alert.alert('Не удалось запечатать', 'Попробуйте ещё раз');
        setIsEditing(true);
        return;
      }
      sealingRef.current = true;
      skipGuardRef.current = true;
      setSealBlocks(blocksRef.current);
      requestAnimationFrame(() => {
        setTimeout(startSealAnimation, keyboardHeightRef.current > 0 ? 280 : 32);
      });
    });
  }, [seal, startSealAnimation]);

  const finishSealAnimation = useCallback(() => {
    sealingRef.current = false;
    skipGuardRef.current = true;
    navigation.goBack();
  }, [navigation]);

  const handleSeal = () => {
    if (sealing || confirmingSeal) {
      return;
    }
    const snapshot: DiaryDocument = { version: 1, blocks: blocksRef.current };
    if (isDocumentBlank(snapshot)) {
      Alert.alert('Пусто', 'Сначала напишите письмо');
      return;
    }
    setConfirmingSeal(true);
  };

  const handleAddPhoto = () => {
    if (readOnly) {
      return;
    }
    Alert.alert('Фото в дневник', 'Куда вставить снимок?', [
      { text: 'Галерея', onPress: () => void pickFromLibrary() },
      { text: 'Камера', onPress: () => void pickFromCamera() },
      { text: 'Отмена', style: 'cancel' },
    ]);
  };

  const handleMoveImage = (blockId: string, translationY: number) => {
    const layoutBox = layoutsRef.current[blockId];
    if (!layoutBox) {
      return;
    }

    const dropY = layoutBox.y + layoutBox.height / 2 + translationY;
    const layouts = blocksRef.current.flatMap((block) => {
      const item = layoutsRef.current[block.id];
      return item ? [{ id: block.id, y: item.y, height: item.height }] : [];
    });
    const toIndex = dropIndexForY(layouts, dropY);
    setBlocks(moveBlock(blocksRef.current, blockId, toIndex));
    markActivity();
  };

  const blurInputs = () => {
    Object.values(inputRefs.current).forEach((ref) => ref?.blur());
  };

  diaryBlockActions.focus = (id) => {
    setFocusedBlockId(id);
    setSelectedImageId(null);
    markActivity();
  };
  diaryBlockActions.changeSpans = (id, spans) => {
    markActivity();
    setBlocks((current) =>
      current.map((item) => (item.id === id && item.type === 'paragraph' ? { ...item, spans } : item)),
    );
  };
  diaryBlockActions.selection = handleParagraphSelection;
  diaryBlockActions.selectImage = (id) => {
    const block = blocksRef.current.find((item) => item.id === id);
    if (!isEditing) {
      if (block?.type === 'image') {
        setPreviewUri(block.uri);
      }
      return;
    }
    blurInputs();
    setSelectedImageId(id);
    setFocusedBlockId(id);
  };
  diaryBlockActions.deleteImage = (id) => {
    const block = blocksRef.current.find((item) => item.id === id);
    Alert.alert('Удалить фото?', 'Снимок пропадёт со страницы после сохранения.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          if (block?.type === 'image') {
            pendingDeletesRef.current.add(block.uri);
          }
          setBlocks(removeBlock(blocksRef.current, id));
          setSelectedImageId(null);
          markActivity();
        },
      },
    ]);
  };
  diaryBlockActions.moveImage = handleMoveImage;
  diaryBlockActions.resizeImage = (id, widthRatio) => {
    setBlocks((current) =>
      current.map((item) => (item.id === id && item.type === 'image' ? { ...item, widthRatio } : item)),
    );
    markActivity();
  };
  diaryBlockActions.drag = setDragging;
  diaryBlockActions.layout = (id, y, height) => {
    layoutsRef.current[id] = { y, height };
  };
  diaryBlockActions.inputRef = (id, ref) => {
    inputRefs.current[id] = ref;
  };

  const parsedDate = parseDateStamp(date);
  const weekdayLabel = format(parsedDate, 'EEEE', { locale: ru });
  const maximumDate = new Date();
  const saveLabel =
    saveStatus === 'saving' || (dirty && saveStatus !== 'error')
      ? 'Сохранение...'
      : saveStatus === 'error'
        ? 'Не сохранено'
        : 'Сохранено';
  const saveIcon = saveStatus === 'error' ? 'alert-circle' : saveLabel === 'Сохранено' ? 'check' : 'cloud';

  const focusedListKind = paragraphListKind(
    blocks.find((block) => block.id === focusedBlockId) ?? blocks.find((block) => block.type === 'paragraph'),
  );

  const toolbar = !loadError && !readOnly ? (
    <DiaryToolbar
      style={typingStyle}
      listKind={focusedListKind}
      onChange={handleFormatChange}
      onToggleList={handleToggleList}
      onAddPhoto={handleAddPhoto}
    />
  ) : null;

  return (
    <View ref={rootRef} style={[styles.root, { backgroundColor: theme.background.start }]} collapsable={false}>
      <ScreenBackground />
      <SafeAreaView style={styles.safe} edges={['top']} pointerEvents={sealing ? 'none' : 'auto'}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Animated.View style={[styles.header, chromeStyle]}>
            <Pressable
              onPress={() => navigation.goBack()}
              hitSlop={8}
              style={styles.headerIcon}
              accessibilityRole="button"
              accessibilityLabel="Назад"
            >
              <Feather name="arrow-left" size={22} color={theme.text.primary} />
            </Pressable>

            <View style={styles.headerTitle}>
              {hideDate ? (
                <Text style={[styles.letterTitle, { color: theme.text.primary }]} numberOfLines={1}>
                  {themeTitle?.trim() || 'Письмо'}
                </Text>
              ) : (
                <DiaryDateButton date={parsedDate} onChange={requestDateChange} maximumDate={maximumDate} />
              )}
              <View style={styles.saveRow}>
                {hideDate ? null : (
                  <Text style={[styles.weekday, { color: theme.text.secondary }]} numberOfLines={1}>
                    {weekdayLabel}
                  </Text>
                )}
                {hideDate || !countLabel ? null : (
                  <Text style={[styles.countLabel, { color: theme.text.secondary }]} numberOfLines={1}>
                    · {countLabel}
                  </Text>
                )}
                {readOnly ? (
                  <Text style={[styles.saveHint, { color: theme.text.secondary }]}>Только чтение</Text>
                ) : (
                  <>
                    <Feather name={saveIcon} size={12} color={theme.text.secondary} />
                    <Text style={[styles.saveHint, { color: theme.text.secondary }]}>{saveLabel}</Text>
                  </>
                )}
              </View>
            </View>

            <View style={styles.headerRight}>
              {kind === 'personal' && !readOnly ? (
                <Pressable
                  onPress={(event) => {
                    setMenuAnchor(contextMenuAnchor(event));
                    setMenuOpen('mood');
                  }}
                  hitSlop={8}
                  style={styles.headerIcon}
                  accessibilityRole="button"
                  accessibilityLabel="Настроение"
                >
                  {selectedMood ? (
                    <MoodIcon moodId={selectedMood} size={18} />
                  ) : (
                    <Feather name="smile" size={18} color={theme.text.secondary} />
                  )}
                  <Feather name="chevron-down" size={12} color={theme.text.secondary} />
                </Pressable>
              ) : null}
              {readOnly || kind !== 'letter' ? null : (
                <Pressable
                  onPress={handleSeal}
                  disabled={sealing || confirmingSeal}
                  style={styles.sealButton}
                  accessibilityRole="button"
                  accessibilityLabel="Запечатать"
                >
                  <Feather name="lock" size={16} color={theme.text.primary} />
                  <Text style={[styles.sealLabel, { color: theme.text.primary }]}>Запечатать</Text>
                </Pressable>
              )}
              {readOnly ? null : extraHeaderAction}
            </View>
          </Animated.View>

          {databaseProfile === 'sandbox' ? (
            <Animated.View style={[styles.bannerWrap, chromeStyle]}>
              <SandboxModeBanner />
            </Animated.View>
          ) : null}

          {themeTitle && !hideDate ? (
            <Animated.Text style={[styles.themeTitle, { color: theme.text.secondary }, chromeStyle]} numberOfLines={2}>
              «{themeTitle}»
            </Animated.Text>
          ) : null}

          {!pinToolbarToKeyboard ? <Animated.View style={chromeStyle}>{toolbar}</Animated.View> : null}

          {isLoading && !startFresh ? (
            <View style={styles.loader}>
              <ActivityIndicator size="large" color={theme.text.primary} />
            </View>
          ) : loadError ? (
            <View style={styles.loader}>
              <Text style={[styles.errorText, { color: theme.text.primary }]}>
                Не удалось открыть страницу
              </Text>
              <Pressable
                onPress={() => void reload()}
                style={styles.retryButton}
                accessibilityRole="button"
                accessibilityLabel="Повторить"
              >
                <Text style={[styles.retryText, { color: theme.text.accent }]}>Повторить</Text>
              </Pressable>
            </View>
          ) : (
            <View
              style={[
                styles.desk,
                {
                  paddingHorizontal: layout.screenPadding,
                  paddingBottom: pinToolbarToKeyboard ? 0 : Math.max(8, insets.bottom),
                },
              ]}
            >
              <View
                ref={paperRef}
                collapsable={false}
                style={[
                  styles.paper,
                  {
                    backgroundColor: paperColor,
                    borderColor: theme.overlay.border,
                    opacity: sealing ? 0 : 1,
                  },
                ]}
                onLayout={(event) => {
                  const { width, height } = event.nativeEvent.layout;
                  setWorkSize((current) =>
                    current.width === width && current.height === height ? current : { width, height },
                  );
                }}
              >
                <ScrollView
                  style={[styles.flex, { backgroundColor: paperColor }]}
                  contentContainerStyle={[
                    styles.paperContent,
                    {
                      paddingHorizontal: paperPadX,
                      paddingTop: paperPadTop,
                      paddingBottom:
                        Platform.OS === 'android' && keyboardHeight > 0
                          ? Math.max(16, keyboardHeight * 0.15)
                          : 16,
                    },
                  ]}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="interactive"
                  scrollEnabled={!dragging}
                  onScrollBeginDrag={() => setSelectedImageId(null)}
                >
                  {blocks.map((block, index) => (
                    <DiaryBlockRow
                      key={block.id}
                      block={block}
                      typingStyle={
                        block.type === 'paragraph' && focusedBlockId === block.id
                          ? typingStyle
                          : DEFAULT_DIARY_TEXT_STYLE
                      }
                      editable={isEditing}
                      selected={block.type === 'image' && isEditing && selectedImageId === block.id}
                      workWidth={block.type === 'image' ? Math.max(0, workSize.width - paperPadX * 2) : 0}
                      workHeight={block.type === 'image' ? Math.max(0, workSize.height - paperPadTop) : 0}
                      surfaceColor={paperColor}
                      listMarker={paragraphListMarker(blocks, index)}
                    />
                  ))}
                </ScrollView>
              </View>
            </View>
          )}

          {pinToolbarToKeyboard ? (
            <Animated.View style={chromeStyle}>{toolbar}</Animated.View>
          ) : null}
        </KeyboardAvoidingView>
      </SafeAreaView>

      <ContextMenu
        visible={menuOpen === 'mood'}
        anchor={menuAnchor}
        scrollable
        items={TRACKER_MOODS.map((mood) => ({
          id: mood.id,
          label: mood.label,
          selected: selectedMood === mood.id,
        }))}
        onSelect={(id) => {
          setMenuOpen(null);
          markActivity();
          setMoods((current) => (current[0] === id ? [] : [id as TrackerMood]));
        }}
        onClose={() => setMenuOpen(null)}
      />

      <Modal visible={Boolean(previewUri)} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
        <Pressable style={styles.previewOverlay} onPress={() => setPreviewUri(null)}>
          {previewUri ? <Image source={{ uri: previewUri }} style={styles.previewImage} contentFit="contain" /> : null}
        </Pressable>
      </Modal>

      <SealLetterConfirmModal
        visible={confirmingSeal}
        onCancel={() => setConfirmingSeal(false)}
        onConfirm={confirmSeal}
      />

      <SealLetterAnimation
        visible={sealing}
        paperFrame={paperFrame}
        blocks={sealBlocks}
        onComplete={finishSealAnimation}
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
  flex: {
    flex: 1,
  },
  header: {
    height: layout.screenHeaderHeight,
    paddingHorizontal: layout.screenPadding,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIcon: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  headerTitle: {
    flex: 1,
    marginLeft: 4,
    marginRight: 8,
    justifyContent: 'center',
  },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  weekday: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    textTransform: 'capitalize',
    marginRight: 6,
    ...Platform.select({
      android: { includeFontPadding: false },
      default: {},
    }),
  },
  countLabel: {
    flexShrink: 1,
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    marginRight: 6,
    ...Platform.select({
      android: { includeFontPadding: false },
      default: {},
    }),
  },
  saveHint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    ...Platform.select({
      android: { includeFontPadding: false },
      default: {},
    }),
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sealButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 36,
  },
  sealLabel: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 13,
  },
  bannerWrap: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: 8,
  },
  themeTitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
    paddingHorizontal: layout.screenPadding,
    paddingTop: 6,
  },
  letterTitle: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 18,
    fontWeight: '500',
    ...Platform.select({
      android: { includeFontPadding: false },
      default: {},
    }),
  },
  desk: {
    flex: 1,
    paddingTop: 8,
    alignItems: 'center',
  },
  paper: {
    flex: 1,
    width: '100%',
    maxWidth: PAPER_MAX_WIDTH,
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  paperContent: {
    flexGrow: 1,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  errorText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    textAlign: 'center',
  },
  retryButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  retryText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
});
