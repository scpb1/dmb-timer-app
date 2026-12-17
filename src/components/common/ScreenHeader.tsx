import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface ScreenHeaderProps {
  title: string;
  right?: ReactNode;
  onBack?: () => void;
}

/** Строка заголовка страницы. Высота и боковые отступы общие для всего приложения. */
export function ScreenHeader({ title, right, onBack }: ScreenHeaderProps) {
  const theme = useAppTheme();
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={8}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Назад"
        >
          <Feather name="chevron-left" size={26} color={theme.text.primary} />
        </Pressable>
      ) : null}
      <Text style={[styles.title, { color: theme.text.primary }]} numberOfLines={1}>
        {title}
      </Text>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: layout.screenHeaderHeight,
    paddingHorizontal: layout.screenPadding,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    width: 36,
    height: 36,
    marginLeft: -8,
    marginRight: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 24,
  },
  right: {
    marginLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
});
