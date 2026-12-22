import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { logger } from '@/utils/logger';
import {
  deleteHomeWidgetInstance,
  emptyHomeWidgetModels,
  loadHomeWidgetContext,
  renderLockedHomeWidget,
} from '@/utils/timerWidget';
import { designSizeForHomeWidget, lockedDrawSize } from '@/utils/widgetShape';
import { homeWidgetElement } from '@/widgets/homeWidgetElement';
import { WidgetCanvas } from '@/widgets/WidgetCanvas';

function fallbackWidget(name: string, cell: { width: number; height: number }) {
  const design = designSizeForHomeWidget(name);
  const safeCell = cell.width > 0 && cell.height > 0 ? cell : design;
  const draw = lockedDrawSize(safeCell, design);
  return (
    <WidgetCanvas
      cellWidth={safeCell.width}
      cellHeight={safeCell.height}
      designWidth={design.width}
      designHeight={design.height}
    >
      {homeWidgetElement(name, emptyHomeWidgetModels(draw, name))}
    </WidgetCanvas>
  );
}

async function renderHomeWidget(props: WidgetTaskHandlerProps, widgetAction: string) {
  const viewport = {
    width: props.widgetInfo.width,
    height: props.widgetInfo.height,
  };
  const ctx = await loadHomeWidgetContext({ readOnly: true });
  return renderLockedHomeWidget({
    ctx,
    widgetName: props.widgetInfo.widgetName,
    widgetId: props.widgetInfo.widgetId,
    cell: viewport,
    widgetAction,
    readOnly: true,
  });
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const viewport = {
        width: props.widgetInfo.width,
        height: props.widgetInfo.height,
      };
      const name = props.widgetInfo.widgetName;
      try {
        props.renderWidget(await renderHomeWidget(props, props.widgetAction));
      } catch (error) {
        logger.error(
          `Не удалось обновить виджет ${name} ${props.widgetInfo.widgetId} ${props.widgetAction}`,
          error,
        );
        try {
          props.renderWidget(await renderHomeWidget(props, props.widgetAction));
        } catch (retryError) {
          logger.error(
            `Не удалось перерисовать снимок виджета ${name} ${props.widgetInfo.widgetId}`,
            retryError,
          );
          props.renderWidget(fallbackWidget(name, viewport));
        }
      }
      break;
    }
    case 'WIDGET_DELETED': {
      try {
        await deleteHomeWidgetInstance(props.widgetInfo.widgetId, true);
      } catch (error) {
        logger.error('Не удалось удалить снимок виджета', error);
      }
      break;
    }
    default:
      break;
  }
}
