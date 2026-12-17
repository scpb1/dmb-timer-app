import { useMemo } from 'react';

import './SegmentedCircularProgress.css';

const DEFAULT_SIZE = 280;
const RING_THICKNESS = 32;
const GAP_ANGLE_DEG = 1.4;

function describeSegmentPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngleDeg: number,
  endAngleDeg: number,
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const startRad = toRad(startAngleDeg);
  const endRad = toRad(endAngleDeg);
  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;

  const ix1 = cx + innerRadius * Math.cos(startRad);
  const iy1 = cy + innerRadius * Math.sin(startRad);
  const ox1 = cx + outerRadius * Math.cos(startRad);
  const oy1 = cy + outerRadius * Math.sin(startRad);
  const ox2 = cx + outerRadius * Math.cos(endRad);
  const oy2 = cy + outerRadius * Math.sin(endRad);
  const ix2 = cx + innerRadius * Math.cos(endRad);
  const iy2 = cy + innerRadius * Math.sin(endRad);

  return [
    `M ${ix1} ${iy1}`,
    `L ${ox1} ${oy1}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${ox2} ${oy2}`,
    `L ${ix2} ${iy2}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix1} ${iy1}`,
    'Z',
  ].join(' ');
}

function chunkPaths(paths: string[], size = 48): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < paths.length; i += size) {
    chunks.push(paths.slice(i, i + size).join(' '));
  }
  return chunks;
}

interface SegmentedCircularProgressProps {
  segmentCount: number;
  filledCount: number;
  primaryValue: string;
  secondaryValue?: string | null;
  unitLabel: string;
  size?: number;
}

export function SegmentedCircularProgress({
  segmentCount,
  filledCount,
  primaryValue,
  secondaryValue,
  unitLabel,
  size = DEFAULT_SIZE,
}: SegmentedCircularProgressProps) {
  const cx = size / 2;
  const cy = size / 2;
  const outerRadius = size / 2 - 4;
  const innerRadius = outerRadius - RING_THICKNESS;

  const { filledChunks, emptyChunks } = useMemo(() => {
    const safeCount = Math.max(1, segmentCount);
    const safeFilled = Math.min(safeCount, Math.max(0, filledCount));
    const anglePer = (360 - safeCount * GAP_ANGLE_DEG) / safeCount;

    const filledPaths: string[] = [];
    const emptyPaths: string[] = [];

    for (let i = 0; i < safeCount; i += 1) {
      const start = i * (anglePer + GAP_ANGLE_DEG);
      const end = start + anglePer;
      const path = describeSegmentPath(cx, cy, innerRadius, outerRadius, start, end);
      if (i < safeFilled) {
        filledPaths.push(path);
      } else {
        emptyPaths.push(path);
      }
    }

    return {
      filledChunks: chunkPaths(filledPaths),
      emptyChunks: chunkPaths(emptyPaths),
    };
  }, [segmentCount, filledCount, cx, cy, innerRadius, outerRadius]);

  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <g className="ring-segments-empty">
          {emptyChunks.map((d, index) => (
            <path key={`e-${index}`} d={d} />
          ))}
        </g>
        <g className="ring-segments-filled">
          {filledChunks.map((d, index) => (
            <path key={`f-${index}`} d={d} />
          ))}
        </g>
      </svg>
      <div className="ring-center">
        <div className="ring-center-primary">{primaryValue}</div>
        {secondaryValue ? (
          <div className="ring-center-secondary">{secondaryValue}</div>
        ) : null}
        {unitLabel ? <div className="ring-center-unit">{unitLabel}</div> : null}
      </div>
    </div>
  );
}