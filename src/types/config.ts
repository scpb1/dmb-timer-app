export const CONFIG_KEYS = {
  ONBOARDING_COMPLETED: 'onboarding_completed',
  USER_NAME: 'user_name',
  PARTNER_NAME: 'partner_name',
  ENLISTMENT_DATE: 'enlistment_date',
  DEMOBILIZATION_DATE: 'demobilization_date',
  PROGRESS_PERCENT: 'progress_percent',
  DAYS_PASSED: 'days_passed',
  DAYS_LEFT: 'days_left',
  TIMER_TYPE: 'timer_type',
  PROGRESS_BAR_MODE: 'progress_bar_mode',
  PERCENT_DECIMAL_PLACES: 'percent_decimal_places',
  TIMER_CENTER_DISPLAY: 'timer_center_display',
  STAT_CARD_MODE: 'stat_card_mode',
  TIMER_BACKGROUND_IMAGE: 'timer_background_image',
  TIMER_BACKGROUND_FOCUS_X: 'timer_background_focus_x',
  TIMER_BACKGROUND_FOCUS_Y: 'timer_background_focus_y',
  TIMER_BACKGROUND_DIM: 'timer_background_dim',
  TIMER_UPCOMING_PREVIEW: 'timer_upcoming_preview',
  TIMER_UPCOMING_PINNED_REF: 'timer_upcoming_pinned_ref',
  TIMER_PHOTO_STAT_BORDER: 'timer_photo_stat_border',
  TIMER_PHOTO_UPCOMING_BORDER: 'timer_photo_upcoming_border',
  DOT_GRID_CELL_SHAPE: 'dot_grid_cell_shape',
  MILESTONES_LAYOUT: 'timer_milestones_layout',
  /** 'calendar' | 'timer' — как считать ддд и даты вех */
  DDD_COUNT_MODE: 'ddd_count_mode',
  EVENTS_DATA: 'events_data',
  HOLIDAYS_DATA: 'holidays_data',
  TRACKERS_CALLS_DATA: 'trackers_calls_data',
  TRACKERS_MEETINGS_DATA: 'trackers_meetings_data',
  /** Посылки и передачки: список и напоминание «давно не отправляла» */
  PARCELS_DATA: 'parcels_data',
  /** Якорь молчания, по которому утренний пуш уже поставлен: `yyyy-MM-dd:interval` */
  PARCEL_REMINDER_ANCHOR: 'parcel_reminder_anchor',
  CUSTOM_TIMERS_DATA: 'custom_timers_data',
  /** Настройки виджетов рабочего стола */
  WIDGET_STUDIO_DATA: 'widget_studio_data',
  /** Снимки оформления экземпляров на рабочем столе, ключ — widgetId */
  WIDGET_INSTANCE_DATA: 'widget_instance_data',
  ACTIVE_TIMER_ID: 'active_timer_id',
  SERVICE_SUMMARY_AUTO_SHOWN_DATE: 'service_summary_auto_shown_date',
  /** +1 при каждом фокусе главного экрана с таймером */
  TIMER_HOME_VISIT_COUNT: 'timer_home_visit_count',
  SANDBOX_SEED_VERSION: 'sandbox_seed_version',
  COLOR_THEME_ID: 'color_theme_id',
  /** 'true' | 'false' — локальные пуши о праздниках и событиях */
  NOTIFICATIONS_ENABLED: 'notifications_enabled',
  /** Сколько медалей срока уже показали. Первый запуск молчит. */
  MEDALS_SEEN_COUNT: 'medals_seen_count',
} as const;

export type ConfigKey = (typeof CONFIG_KEYS)[keyof typeof CONFIG_KEYS];
