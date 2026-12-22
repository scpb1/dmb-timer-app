import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { layout, useAppTheme } from '@/theme';

interface DiaryListSkeletonProps {
  variant: 'personal' | 'letters';
  padded?: boolean;
}

const PERSONAL_ROWS = 7;
const LETTER_CARDS = 3;

/** Заглушка ленты: рисуется сразу, пока записи ещё читаются. */
export function DiaryListSkeleton({ variant, padded = false }: DiaryListSkeletonProps) {
  const theme = useAppTheme();
  const bone = theme.overlay.muted;

  return (
    <View
      style={padded ? styles.padded : null}
      accessibilityRole="progressbar"
      accessibilityLabel={variant === 'letters' ? 'Загрузка писем' : 'Загрузка дневника'}
    >
      <ActivityIndicator color={theme.text.secondary} style={styles.spinner} />
      {variant === 'letters' ? (
        <View>
          {Array.from({ length: LETTER_CARDS }, (_, index) => (
            <View
              key={index}
              style={[
                styles.envelope,
                {
                  backgroundColor: bone,
                  borderColor: theme.overlay.border,
                  marginTop: index === 0 ? 0 : -28,
                },
              ]}
            />
          ))}
        </View>
      ) : (
        <View>
          {Array.from({ length: PERSONAL_ROWS }, (_, index) => (
            <View
              key={index}
              style={[styles.row, { borderBottomColor: theme.overlay.border }]}
            >
              <View style={[styles.line, styles.date, { backgroundColor: bone }]} />
              <View style={[styles.line, styles.long, { backgroundColor: bone }]} />
              <View style={[styles.line, styles.short, { backgroundColor: bone }]} />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  padded: {
    paddingHorizontal: layout.screenPadding,
  },
  spinner: {
    marginTop: 8,
    marginBottom: 12,
  },
  row: {
    paddingVertical: 14,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  line: {
    height: 12,
    borderRadius: 4,
  },
  date: {
    width: '46%',
    height: 14,
  },
  long: {
    width: '100%',
  },
  short: {
    width: '72%',
  },
  envelope: {
    width: '100%',
    aspectRatio: 2,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
