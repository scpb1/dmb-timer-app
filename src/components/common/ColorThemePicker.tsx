import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  USER_VISIBLE_COLOR_THEMES,
  getColorTheme,
  useAppTheme,
  useColorTheme,
  type AppColorTheme,
} from '@/theme';
import { typography } from '@/theme/typography';

export function ColorThemeSwatch({
  item,
  selected,
  onPress,
  accessibilityLabel,
}: {
  item: Pick<AppColorTheme, 'colors'>;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const theme = useAppTheme();

  return (
    <Pressable
      style={styles.cell}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
    >
      <View
        style={[
          styles.swatch,
          {
            backgroundColor: item.colors.background.mid,
            borderColor: selected ? theme.text.accent : item.colors.overlay.border,
            borderWidth: selected ? 2 : 1,
          },
        ]}
      >
        <View style={[styles.swatchDot, { backgroundColor: item.colors.text.accent }]} />
      </View>
    </Pressable>
  );
}

function ThemeSwatchGrid({
  items,
  themeId,
  onSelect,
}: {
  items: AppColorTheme[];
  themeId: string;
  onSelect: (id: AppColorTheme['id']) => void;
}) {
  return (
    <View style={styles.grid}>
      {items.map((item) => (
        <ColorThemeSwatch
          key={item.id}
          item={item}
          selected={item.id === themeId}
          accessibilityLabel={item.name}
          onPress={() => void onSelect(item.id)}
        />
      ))}
    </View>
  );
}

export function ColorThemeFollowAppSwatch({
  selected,
  onPress,
}: {
  selected: boolean;
  onPress: () => void;
}) {
  const { themeId } = useColorTheme();
  const preview = getColorTheme(themeId);

  return (
    <View style={styles.grid}>
      <ColorThemeSwatch
        item={preview}
        selected={selected}
        accessibilityLabel="Тема приложения"
        onPress={onPress}
      />
    </View>
  );
}

export function ColorThemeSwatchSections({
  selectedId,
  onSelect,
  themes = USER_VISIBLE_COLOR_THEMES,
}: {
  selectedId: string;
  onSelect: (id: AppColorTheme['id']) => void;
  themes?: AppColorTheme[];
}) {
  const theme = useAppTheme();
  const lightThemes = themes.filter((item) => item.scheme === 'light');
  const darkThemes = themes.filter((item) => item.scheme === 'dark');

  return (
    <View style={styles.wrap}>
      <Text style={[styles.groupTitle, { color: theme.text.secondary }]}>Светлые</Text>
      <ThemeSwatchGrid items={lightThemes} themeId={selectedId} onSelect={onSelect} />

      <Text style={[styles.groupTitle, { color: theme.text.secondary }]}>Тёмные</Text>
      <ThemeSwatchGrid items={darkThemes} themeId={selectedId} onSelect={onSelect} />
    </View>
  );
}

/** Сетка тем: однотонный фон и точка акцента. */
export function ColorThemePicker() {
  const { themeId, setColorTheme } = useColorTheme();

  return <ColorThemeSwatchSections selectedId={themeId} onSelect={setColorTheme} />;
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 8,
    marginTop: 8,
  },
  groupTitle: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -3,
  },
  cell: {
    width: '33.333%',
    alignItems: 'center',
    paddingHorizontal: 3,
    marginBottom: 10,
  },
  swatch: {
    width: '100%',
    aspectRatio: 1.75,
    borderRadius: 4,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});