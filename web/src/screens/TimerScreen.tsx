import {
  buildDisplayHolidays,
  formatHolidayDate,
} from '@/utils/holidayCalculations';
import type { TimerCenterDisplay, TimerUpcomingPreviewMode } from '@/types/timer';

import { InstallPromo } from '../components/InstallPromo';
import { SegmentedCircularProgress } from '../components/timer/SegmentedCircularProgress';
import { SegmentedLinearProgress } from '../components/timer/SegmentedLinearProgress';
import { useDesktopLayout } from '../hooks/useMediaQuery';
import { useNow } from '../hooks/useNow';
import { ensureFullStorageFields } from '../storage/fullStorage';
import { holidaysStorageForMode, type WebStorage } from '../storage/schema';
import { resolveActiveTimer } from '../utils/activeTimer';
import { nearestHolidayInService } from '../utils/nearestHoliday';
import { buildServiceTimerView } from '../utils/serviceTimer';
import { pickUpcomingHoliday, serviceRangeFromStorage } from '../utils/upcomingHoliday';

function StatCard({
  title,
  primary,
  unit,
  details,
}: {
  title: string;
  primary: string | number;
  unit: string;
  details?: string[];
}) {
  return (
    <div className="stat-card">
      <div className="stat-card-label">{title}</div>
      <div className="stat-card-value">{primary}</div>
      <div className="stat-card-unit">{unit}</div>
      {details && details.length > 0 ? (
        <div className="stat-card-detail">{details.join(' · ')}</div>
      ) : null}
    </div>
  );
}

interface TimerScreenProps {
  storage: WebStorage;
  fullMode: boolean;
  timerSettings?: WebStorage['timerSettings'];
  onTimerSettingsChange?: (settings: NonNullable<WebStorage['timerSettings']>) => void;
  onDismissInstallPromo?: () => void;
  onOpenService?: () => void;
}

export function TimerScreen({
  storage,
  fullMode,
  timerSettings,
  onTimerSettingsChange,
  onDismissInstallPromo,
  onOpenService,
}: TimerScreenProps) {
  const now = useNow(1000);
  const desktop = useDesktopLayout();

  if (!storage.enlistmentDate || !storage.demobilizationDate) {
    return null;
  }

  const settings = fullMode ? (timerSettings ?? ensureFullStorageFields(storage).timerSettings) : undefined;
  const active = fullMode ? resolveActiveTimer(storage) : null;

  const startIso = active?.startIso ?? storage.enlistmentDate;
  const endIso = active?.endIso ?? storage.demobilizationDate;
  const title = active?.name ?? (storage.partnerName.trim() || 'Служба');

  const progressMode = settings?.progressBarMode ?? 'days';

  const view = buildServiceTimerView(startIso, endIso, {
    centerDisplay: settings?.centerDisplay ?? 'remaining',
    statCardMode: settings?.statCardMode ?? 'days',
    progressBarMode: progressMode,
    kind: active?.kind ?? 'service',
    now,
  });
  const { progress, center, stats } = view;

  const serviceRange = serviceRangeFromStorage(
    storage.enlistmentDate,
    storage.demobilizationDate,
  );
  const holidayStorage = holidaysStorageForMode(storage, fullMode);
  const holidaysInService = buildDisplayHolidays(holidayStorage, new Date(), serviceRange);

  let upcoming = nearestHolidayInService(
    storage.enlistmentDate,
    storage.demobilizationDate,
    holidayStorage,
  );
  if (fullMode && settings) {
    upcoming = pickUpcomingHoliday(
      settings.timerUpcomingPreview,
      settings.timerUpcomingPinnedRef,
      holidaysInService,
    );
  }

  const timerType = settings?.timerType ?? 'circular';

  const patchSettings = (partial: Partial<NonNullable<WebStorage['timerSettings']>>) => {
    if (!settings || !onTimerSettingsChange) {
      return;
    }
    onTimerSettingsChange({ ...settings, ...partial });
  };

  const toggleCenter = () => {
    const next: TimerCenterDisplay =
      settings?.centerDisplay === 'elapsed' ? 'remaining' : 'elapsed';
    patchSettings({ centerDisplay: next });
  };

  const pinUpcoming = (holidayId: string) => {
    patchSettings({
      timerUpcomingPreview: 'pinned' satisfies TimerUpcomingPreviewMode,
      timerUpcomingPinnedRef: `holiday:${holidayId}`,
    });
  };

  const visual =
    timerType === 'linear' && fullMode && settings ? (
      <SegmentedLinearProgress
        mode={progressMode}
        progress={progress}
        centerDisplay={settings.centerDisplay}
      />
    ) : (
      <SegmentedCircularProgress
        segmentCount={progress.segmentCounts[progressMode]}
        filledCount={progress.filledSegments[progressMode]}
        primaryValue={center.primaryValue}
        secondaryValue={center.secondaryValue}
        unitLabel={center.unitLabel}
        size={desktop ? 340 : 280}
      />
    );

  return (
    <div className={`timer-screen${timerType === 'linear' ? ' timer-screen-linear' : ''}`}>
      <div className="timer-hero">
        <div className="timer-hero-visual">
          <p className="timer-title">{title}</p>

          {fullMode && settings ? (
            <div className="timer-center-toggle">
              <button type="button" className="chip" style={{ fontSize: 13 }} onClick={toggleCenter}>
                В центре: {settings.centerDisplay === 'elapsed' ? 'прошло' : 'осталось'}
              </button>
            </div>
          ) : null}

          {visual}
        </div>

        <div className="timer-hero-aside">
          <div className="stat-pair">
            <StatCard
              title="прошло"
              primary={stats.elapsed.primaryValue}
              unit={stats.elapsed.unitLabel}
              details={stats.elapsed.detailLines}
            />
            <StatCard
              title="осталось"
              primary={stats.remaining.primaryValue}
              unit={stats.remaining.unitLabel}
              details={stats.remaining.detailLines}
            />
          </div>

          {upcoming ? (
            <div
              className="card upcoming-card"
              style={{
                marginTop: 20,
                borderColor: 'var(--holiday-card-border)',
                background: 'var(--holiday-card-bg)',
              }}
            >
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Ближайший праздник
              </div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{upcoming.name}</div>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
                {formatHolidayDate(upcoming)}
              </div>
              {fullMode && settings?.timerUpcomingPreview === 'pinned' && upcoming ? (
                <button
                  type="button"
                  className="chip"
                  style={{ marginTop: 10 }}
                  onClick={() => pinUpcoming(upcoming.id)}
                >
                  Закрепить этот
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {onOpenService ? (
        <button type="button" className="card ritual-service-btn" onClick={onOpenService}>
          <span>
            <span className="ritual-title">Служба</span>
            <span className="ritual-body" style={{ display: 'block' }}>
              Сегодня и цифры срока
            </span>
          </span>
          <span aria-hidden>›</span>
        </button>
      ) : null}

      <InstallPromo storage={storage} onDismiss={onDismissInstallPromo} />
    </div>
  );
}