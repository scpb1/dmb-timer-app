import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSharedValue } from 'react-native-reanimated';

import { ContextMenu, contextMenuAnchor, type ContextMenuAnchor } from '@/components/common/ContextMenu';
import { ScrollRail } from '@/components/common/ScrollRail';
import { ColorWheelPicker } from '@/components/diary/ColorWheelPicker';
import { opaqueOn } from '@/components/diary/envelopeArt';
import { layout, useColorTheme } from '@/theme';
import type { ColorScheme, ColorTokens } from '@/theme';
import { typography } from '@/theme/typography';
import {
  DIARY_FONT_SIZES,
  DIARY_HIGHLIGHT_COLORS,
  type DiaryListKind,
  type DiaryTextStyle,
} from '@/types/diary';
import { diaryFontLabel, listDiaryFonts, resolveDiaryFontFamily } from '@/utils/diaryFonts';

interface DiaryToolbarProps {
  style: DiaryTextStyle;
  listKind?: DiaryListKind | null;
  onChange: (patch: Partial<DiaryTextStyle>) => void;
  onToggleList?: (kind: DiaryListKind) => void;
  onAddPhoto?: () => void;
}

/** Компактная панель форматирования листа дневника */
export function DiaryToolbar({
  style,
  listKind = null,
  onChange,
  onToggleList,
  onAddPhoto,
}: DiaryToolbarProps) {
  const { theme: colorTheme, colors: theme } = useColorTheme();
  const surface = opaqueOn(theme.overlay.fill, theme.background.start);
  const styles = createToolbarStyles(theme, colorTheme.scheme, surface);
  const [colorVisible, setColorVisible] = useState(false);
  const [highlightVisible, setHighlightVisible] = useState(false);
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [sizeAnchor, setSizeAnchor] = useState<ContextMenuAnchor | null>(null);
  const [fontAnchor, setFontAnchor] = useState<ContextMenuAnchor | null>(null);
  const fonts = listDiaryFonts();
  const fontLabel = diaryFontLabel(style.fontId);
  const scrollX = useSharedValue(0);
  const contentWidth = useSharedValue(0);
  const viewportWidth = useSharedValue(0);

  return (
    <View style={styles.wrap}>
      <View style={styles.pill}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.row}
          scrollEventThrottle={16}
          onScroll={(event) => {
            scrollX.value = event.nativeEvent.contentOffset.x;
          }}
          onContentSizeChange={(width) => {
            contentWidth.value = width;
          }}
          onLayout={(event) => {
            viewportWidth.value = event.nativeEvent.layout.width;
          }}
        >
          <Pressable
            style={styles.fontTrigger}
            onPress={(event) => {
              setFontAnchor(contextMenuAnchor(event));
              setFontMenuOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Шрифт"
          >
            <Text
              style={[styles.fontValue, { fontFamily: resolveDiaryFontFamily(style.fontId) }]}
              numberOfLines={1}
            >
              {fontLabel}
            </Text>
            <Feather name="chevron-down" size={14} color={theme.text.secondary} />
          </Pressable>

          <Pressable
            style={styles.sizeTrigger}
            onPress={(event) => {
              setSizeAnchor(contextMenuAnchor(event));
              setSizeMenuOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Размер шрифта"
          >
            <Text style={styles.sizeValue}>{style.fontSize}</Text>
            <Feather name="chevron-down" size={14} color={theme.text.secondary} />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={[styles.iconButton, style.underline && styles.iconButtonActive]}
            onPress={() => onChange({ underline: !style.underline })}
            accessibilityRole="button"
            accessibilityLabel="Подчёркнутый"
          >
            <Text
              style={[styles.formatGlyph, styles.underlineGlyph, style.underline && styles.formatGlyphActive]}
            >
              U
            </Text>
          </Pressable>
          <Pressable
            style={[styles.iconButton, Boolean(style.highlight) && styles.iconButtonActive]}
            onPress={() => setHighlightVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Маркер"
          >
            <Text
              style={[
                styles.highlightGlyph,
                style.highlight ? { backgroundColor: style.highlight, color: theme.text.primary } : null,
              ]}
            >
              A
            </Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={[styles.iconButton, listKind === 'bullet' && styles.iconButtonActive]}
            onPress={() => onToggleList?.('bullet')}
            accessibilityRole="button"
            accessibilityLabel="Маркированный список"
          >
            <Feather
              name="list"
              size={18}
              color={listKind === 'bullet' ? theme.text.primary : theme.text.secondary}
            />
          </Pressable>
          <Pressable
            style={[styles.iconButton, listKind === 'numbered' && styles.iconButtonActive]}
            onPress={() => onToggleList?.('numbered')}
            accessibilityRole="button"
            accessibilityLabel="Нумерованный список"
          >
            <Text
              style={[
                styles.formatGlyph,
                listKind === 'numbered' && styles.formatGlyphActive,
              ]}
            >
              1.
            </Text>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={styles.colorButton}
            onPress={() => setColorVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Цвет текста"
          >
            <View style={[styles.colorSwatch, { backgroundColor: style.color, borderColor: theme.overlay.border }]} />
          </Pressable>

          {onAddPhoto ? (
            <>
              <View style={styles.divider} />
              <Pressable
                style={styles.iconButton}
                onPress={onAddPhoto}
                accessibilityRole="button"
                accessibilityLabel="Добавить фото"
              >
                <Feather name="image" size={18} color={theme.text.secondary} />
              </Pressable>
            </>
          ) : null}
        </ScrollView>
      </View>
      <ScrollRail
        axis="horizontal"
        scrollOffset={scrollX}
        contentLength={contentWidth}
        viewportLength={viewportWidth}
        trackColor={theme.overlay.border}
        thumbColor={theme.text.secondary}
        style={styles.hScrollRail}
      />

      <ContextMenu
        visible={fontMenuOpen}
        anchor={fontAnchor}
        scrollable={fonts.length > 6}
        items={fonts.map((font) => ({
          id: font.id,
          label: font.label,
          selected: font.id === style.fontId,
          fontFamily: font.fontFamily,
        }))}
        onSelect={(id) => {
          onChange({ fontId: id });
          setFontMenuOpen(false);
        }}
        onClose={() => setFontMenuOpen(false)}
      />

      <ContextMenu
        visible={sizeMenuOpen}
        anchor={sizeAnchor}
        items={DIARY_FONT_SIZES.map((size) => ({
          id: String(size),
          label: String(size),
          selected: size === style.fontSize,
        }))}
        onSelect={(id) => {
          onChange({ fontSize: Number(id) });
          setSizeMenuOpen(false);
        }}
        onClose={() => setSizeMenuOpen(false)}
      />

      <HighlightPalette
        visible={highlightVisible}
        color={style.highlight}
        onChange={(hex) => onChange({ highlight: hex })}
        onClose={() => setHighlightVisible(false)}
      />

      <ColorWheelPicker
        visible={colorVisible}
        color={style.color}
        onChange={(hex) => onChange({ color: hex })}
        onClose={() => setColorVisible(false)}
      />
    </View>
  );
}

function HighlightPalette({
  visible,
  color,
  onChange,
  onClose,
}: {
  visible: boolean;
  color: string | null;
  onChange: (hex: string | null) => void;
  onClose: () => void;
}) {
  const { colors: theme } = useColorTheme();
  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      presentationStyle="overFullScreen"
    >
      <Pressable style={paletteStyles.overlay} onPress={onClose} accessibilityRole="button" accessibilityLabel="Закрыть маркер">
        <Pressable
          style={[paletteStyles.card, { backgroundColor: theme.background.mid, borderColor: theme.overlay.border }]}
          onPress={(event) => event.stopPropagation()}
        >
          <Text style={[paletteStyles.title, { color: theme.text.primary }]}>Маркер</Text>
          <View style={paletteStyles.row}>
            <Pressable
              onPress={() => {
                onChange(null);
                onClose();
              }}
              style={[
                paletteStyles.swatch,
                paletteStyles.none,
                { borderColor: theme.overlay.border },
                color == null && { borderColor: theme.text.accent },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Без маркера"
            >
              <View style={[paletteStyles.noneLine, { backgroundColor: theme.text.secondary }]} />
            </Pressable>
            {DIARY_HIGHLIGHT_COLORS.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => {
                  onChange(color === hex ? null : hex);
                  onClose();
                }}
                style={[
                  paletteStyles.swatch,
                  { backgroundColor: hex, borderColor: color === hex ? theme.text.accent : theme.overlay.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Маркер ${hex}`}
              />
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function createToolbarStyles(theme: ColorTokens, scheme: ColorScheme, surface: string) {
  return StyleSheet.create({
    wrap: {
      zIndex: 4,
      paddingHorizontal: layout.screenPadding,
      paddingTop: 6,
      paddingBottom: 8,
      alignItems: 'center',
    },
    pill: {
      width: '100%',
      maxWidth: 800,
      height: 40,
      borderRadius: layout.cardBorderRadius,
      backgroundColor: surface,
      borderWidth: 1,
      borderColor: theme.overlay.border,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    hScrollRail: {
      width: '100%',
      maxWidth: 800,
      marginTop: 10,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      gap: 2,
      minHeight: 40,
    },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: layout.cardBorderRadius,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconButtonActive: {
      backgroundColor: scheme === 'light' ? 'rgba(255, 255, 255, 0.75)' : theme.overlay.muted,
    },
    formatGlyph: {
      fontFamily: typography.fontFamily.sansBold,
      fontSize: 16,
      color: theme.text.secondary,
    },
    formatGlyphActive: {
      color: theme.text.primary,
    },
    underlineGlyph: {
      textDecorationLine: 'underline',
    },
    highlightGlyph: {
      fontFamily: typography.fontFamily.sansBold,
      fontSize: 14,
      color: theme.text.secondary,
      paddingHorizontal: 4,
      paddingVertical: 1,
      borderRadius: 3,
      overflow: 'hidden',
    },
    divider: {
      width: StyleSheet.hairlineWidth,
      height: 18,
      backgroundColor: theme.overlay.border,
      marginHorizontal: 4,
    },
    fontTrigger: {
      maxWidth: 148,
      height: 32,
      paddingHorizontal: 8,
      borderRadius: layout.cardBorderRadius,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    fontValue: {
      fontSize: 13,
      color: theme.text.secondary,
      maxWidth: 118,
    },
    sizeTrigger: {
      minWidth: 52,
      height: 32,
      paddingHorizontal: 8,
      borderRadius: layout.cardBorderRadius,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    sizeValue: {
      fontFamily: typography.fontFamily.sans,
      fontSize: 13,
      color: theme.text.secondary,
    },
    colorButton: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
    },
    colorSwatch: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1,
    },
  });
}

const paletteStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.28)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    padding: 16,
    minWidth: 260,
  },
  title: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
  },
  none: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  noneLine: {
    width: 18,
    height: 2,
    transform: [{ rotate: '-45deg' }],
  },
});
