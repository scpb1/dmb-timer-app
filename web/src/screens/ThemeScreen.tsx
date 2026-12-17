import type { ColorThemeId } from '@/theme/tokens';

import { ColorThemePicker } from '../components/ColorThemePicker';
import { ScreenHeader } from '../components/ScreenHeader';

interface ThemeScreenProps {
  themeId: ColorThemeId;
  onBack: () => void;
  onSelect: (id: ColorThemeId) => void;
}

export function ThemeScreen({ themeId, onBack, onSelect }: ThemeScreenProps) {
  return (
  <>
      <ScreenHeader title="Оформление" onBack={onBack} />
      <div className="screen-main" style={{ paddingBottom: 24 }}>
        <p className="hint" style={{ marginTop: 0 }}>
          Выбор сохраняется сразу.
        </p>
        <ColorThemePicker themeId={themeId} onSelect={onSelect} />
      </div>
    </>
  );
}