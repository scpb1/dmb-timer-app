import { HOME_WIDGET_NAMES, type HomeWidgetName, type WidgetPreviewSize } from '@/types/widgets';
import { WIDGET_SIZE_DP } from '@/utils/widgetDraft';

const HOME_WIDGET_NAME_SET = new Set<string>(HOME_WIDGET_NAMES);

export function sizeForHomeWidget(name: string): WidgetPreviewSize {
  switch (name) {
    case 'TimerLinear':
    case 'HolidayWidgetStrip':
      return 'strip';
    case 'TimerDotGrid':
    case 'StatsWidget':
      return 'wide';
    case 'TimerDotGridTall':
    case 'StatsWidgetTall':
      return 'tall';
    default:
      return 'small';
  }
}

export function designSizeForHomeWidget(name: string): { width: number; height: number } {
  return WIDGET_SIZE_DP[sizeForHomeWidget(name)];
}

/** Вписывает форму в ячейку одним масштабом. Поля ячейки не растягивают плитку. */
export function lockedDrawSize(
  cell: { width: number; height: number },
  design: { width: number; height: number },
): { width: number; height: number; scale: number } {
  const cellWidth = Math.max(1, cell.width);
  const cellHeight = Math.max(1, cell.height);
  const designWidth = Math.max(1, design.width);
  const designHeight = Math.max(1, design.height);
  const scale = Math.min(cellWidth / designWidth, cellHeight / designHeight);
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return {
    width: Math.max(1, Math.round(designWidth * safeScale)),
    height: Math.max(1, Math.round(designHeight * safeScale)),
    scale: safeScale,
  };
}

export function isHomeWidgetName(value: string): value is HomeWidgetName {
  return HOME_WIDGET_NAME_SET.has(value);
}
