import type { WebStorage } from '../storage/schema';
import { ScreenHeader } from '../components/ScreenHeader';
import type {
  ProgressBarMode,
  StatCardMode,
  TimerCenterDisplay,
  TimerType,
  TimerUpcomingPreviewMode,
} from '@/types/timer';
import { ensureFullStorageFields } from '../storage/fullStorage';

const CENTER: { id: TimerCenterDisplay; label: string }[] = [
  { id: 'remaining', label: 'Осталось' },
  { id: 'elapsed', label: 'Прошло' },
];

const STAT: { id: StatCardMode; label: string }[] = [
  { id: 'days', label: 'Дни' },
  { id: 'weeks', label: 'Недели' },
  { id: 'months', label: 'Месяцы' },
];

const PROGRESS: { id: ProgressBarMode; label: string }[] = [
  { id: 'days', label: 'Дни' },
  { id: 'weeks', label: 'Недели' },
  { id: 'months', label: 'Месяцы' },
];

const TYPE: { id: TimerType; label: string }[] = [
  { id: 'circular', label: 'Кольцо' },
  { id: 'linear', label: 'Полоса' },
];

const UPCOMING: { id: TimerUpcomingPreviewMode; label: string }[] = [
  { id: 'off', label: 'Не показывать' },
  { id: 'nearest', label: 'Ближайший' },
  { id: 'pinned', label: 'Закреплённый' },
];

function OptionRow<T extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div style={{ marginBottom: 18 }}>
      <p className="field-label">{title}</p>
      <div className="chip-row" style={{ marginTop: 0 }}>
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className="chip"
            aria-pressed={value === opt.id}
            style={
              value === opt.id
                ? { borderColor: 'var(--text-accent)', color: 'var(--text-accent)' }
                : undefined
            }
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface TimerSettingsScreenProps {
  storage: WebStorage;
  onBack: () => void;
  onSave: (settings: WebStorage['timerSettings']) => void;
}

export function TimerSettingsScreen({ storage, onBack, onSave }: TimerSettingsScreenProps) {
  const full = ensureFullStorageFields(storage);
  const settings = full.timerSettings!;

  const patch = (partial: Partial<NonNullable<WebStorage['timerSettings']>>) => {
    onSave({ ...settings, ...partial });
  };

  return (
    <>
      <ScreenHeader title="Вид таймера" onBack={onBack} />
      <div className="screen-main">
        <OptionRow title="Вид" options={TYPE} value={settings.timerType} onChange={(v) => patch({ timerType: v })} />
        <OptionRow
          title="Шкала прогресса"
          options={PROGRESS}
          value={settings.progressBarMode}
          onChange={(v) => patch({ progressBarMode: v })}
        />
        <OptionRow
          title="В центре"
          options={CENTER}
          value={settings.centerDisplay}
          onChange={(v) => patch({ centerDisplay: v })}
        />
        <OptionRow
          title="Плашки прошло / осталось"
          options={STAT}
          value={settings.statCardMode}
          onChange={(v) => patch({ statCardMode: v })}
        />
        <OptionRow
          title="Карточка праздника"
          options={UPCOMING}
          value={settings.timerUpcomingPreview}
          onChange={(v) => patch({ timerUpcomingPreview: v })}
        />
      </div>
    </>
  );
}