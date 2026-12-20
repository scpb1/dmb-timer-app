import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { logger } from '@/utils/logger';
import {
  buildNamedHomeWidget,
  emptyHomeWidgetModels,
  loadHomeWidgetContext,
} from '@/utils/timerWidget';
import { homeWidgetElement } from '@/widgets/homeWidgetElement';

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
        const ctx = await loadHomeWidgetContext({ readOnly: true });
        const models = await buildNamedHomeWidget(ctx, name, viewport);
        props.renderWidget(homeWidgetElement(name, models));
      } catch (error) {
        logger.error('Не удалось обновить виджет', error);
        if (props.widgetAction === 'WIDGET_ADDED') {
          props.renderWidget(homeWidgetElement(name, emptyHomeWidgetModels(viewport)));
        }
      }
      break;
    }
    default:
      break;
  }
}
