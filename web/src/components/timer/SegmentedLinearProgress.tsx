import { getLinearDisplayValues } from '@/utils/timer/centerDisplay';
import type { ProgressBarMode, TimerCenterDisplay } from '@/types/timer';
import type { ServiceProgress } from '@/utils/timer/types';

import './SegmentedLinearProgress.css';

interface SegmentedLinearProgressProps {
  mode: ProgressBarMode;
  progress: ServiceProgress;
  centerDisplay: TimerCenterDisplay;
  decimalPlaces?: number;
}

export function SegmentedLinearProgress({
  mode,
  progress,
  centerDisplay,
  decimalPlaces = 2,
}: SegmentedLinearProgressProps) {
  const segmentCount = progress.segmentCounts[mode];
  const filledCount = progress.filledSegments[mode];
  const display = getLinearDisplayValues(mode, progress, decimalPlaces, centerDisplay);

  const segments = Array.from({ length: segmentCount }, (_, index) => index < filledCount);

  return (
    <div className="linear-timer">
      <div className="linear-center">
        {display.mode === 'percent' ? (
          <span className="linear-percent">{display.percentText}</span>
        ) : (
          <>
            <span className="linear-value">{display.primaryValue}</span>
            <span className="linear-unit">{display.unitLabel}</span>
          </>
        )}
      </div>
      <div className="linear-track" role="progressbar" aria-valuemin={0} aria-valuemax={segmentCount}>
        {segments.map((filled, index) => (
          <span
            key={index}
            className={`linear-segment${filled ? ' linear-segment-filled' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}