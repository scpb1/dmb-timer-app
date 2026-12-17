import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { logger } from '@/utils/logger';
import { loadHomeWidgetModels } from '@/utils/timerWidget';
import { nativeThemeColors } from '@/utils/widgetStudio';
import { HolidayWidget } from '@/widgets/HolidayWidget';
import { StatsWidget } from '@/widgets/StatsWidget';
import { TimerWidget } from '@/widgets/TimerWidget';

const EMPTY_COLORS = nativeThemeColors(null);

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      try {
        const models = await loadHomeWidgetModels({ readOnly: true });
        const name = props.widgetInfo.widgetName;
        if (name === 'HolidayWidget') {
          props.renderWidget(<HolidayWidget {...models.holiday} />);
          break;
        }
        if (name === 'StatsWidget') {
          props.renderWidget(<StatsWidget {...models.stats} />);
          break;
        }
        if (name === 'StatsSoloWidget') {
          props.renderWidget(<StatsWidget {...models.statsSolo} />);
          break;
        }
        const timer = models.timers[name] ?? models.timers.TimerCircular;
        props.renderWidget(<TimerWidget {...timer} />);
      } catch (error) {
        logger.error('Не удалось обновить виджет', error);
        props.renderWidget(
          <TimerWidget
            kind="circular"
            primary="—"
            label="нет дат"
            secondary={null}
            graphicSvg=""
            {...EMPTY_COLORS}
          />,
        );
      }
      break;
    }
    default:
      break;
  }
}
