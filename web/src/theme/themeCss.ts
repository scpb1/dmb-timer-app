import type { AppColorTheme } from '@/theme/tokens';

export function themeToCssVariables(theme: AppColorTheme): Record<string, string> {
  const { colors } = theme;
  return {
    '--bg-start': colors.background.start,
    '--bg-mid': colors.background.mid,
    '--bg-end': colors.background.end,
    '--text-primary': colors.text.primary,
    '--text-secondary': colors.text.secondary,
    '--text-accent': colors.text.accent,
    '--text-inverse': colors.text.inverse,
    '--input-border': colors.input.border,
    '--input-placeholder': colors.input.placeholder,
    '--overlay-border': colors.overlay.border,
    '--overlay-fill': colors.overlay.fill,
    '--overlay-muted': colors.overlay.muted,
    '--holiday-card-bg': colors.holiday.cardBackground,
    '--holiday-card-border': colors.holiday.cardBorder,
  };
}