import { COLOR_THEMES, USER_VISIBLE_COLOR_THEME_COUNT } from '@/theme/themes';
import { COLOR_THEME_IDS, type AppColorTheme, type ColorThemeId } from '@/theme/tokens';

import { useWebTheme } from '../theme/WebThemeProvider';
import './ColorThemePicker.css';

function ThemeSwatchGrid({
  items,
  selectedId,
  onSelect,
}: {
  items: AppColorTheme[];
  selectedId: ColorThemeId;
  onSelect: (id: ColorThemeId) => void;
}) {
  const { theme } = useWebTheme();

  return (
    <div className="theme-grid">
      {items.map((item) => {
        const selected = item.id === selectedId;
        return (
          <button
            key={item.id}
            type="button"
            className="theme-swatch-btn"
            aria-label={item.name}
            aria-pressed={selected}
            onClick={() => onSelect(item.id)}
          >
            <span
              className="theme-swatch"
              style={{
                backgroundColor: item.colors.background.mid,
                borderColor: selected ? theme.colors.text.accent : item.colors.overlay.border,
                borderWidth: selected ? 2 : 1,
              }}
            >
              <span
                className="theme-swatch-dot"
                style={{ backgroundColor: item.colors.text.accent }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ColorThemePicker({
  themeId,
  onSelect,
}: {
  themeId: ColorThemeId;
  onSelect: (id: ColorThemeId) => void;
}) {
  const byId = new Map(COLOR_THEMES.map((t) => [t.id, t] as const));
  const visibleThemes = COLOR_THEME_IDS.slice(0, USER_VISIBLE_COLOR_THEME_COUNT)
    .map((id) => byId.get(id))
    .filter((t): t is AppColorTheme => t != null);
  const lightThemes = visibleThemes.filter((item) => item.scheme === 'light');
  const darkThemes = visibleThemes.filter((item) => item.scheme === 'dark');

  return (
    <div className="theme-picker">
      <p className="theme-group-title">Светлые</p>
      <ThemeSwatchGrid items={lightThemes} selectedId={themeId} onSelect={onSelect} />
      <p className="theme-group-title">Тёмные</p>
      <ThemeSwatchGrid items={darkThemes} selectedId={themeId} onSelect={onSelect} />
    </div>
  );
}