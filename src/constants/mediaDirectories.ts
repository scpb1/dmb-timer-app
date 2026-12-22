/** Имена папок в documentDirectory. Их же используют дневник, трекеры, песочница и фоны. */
export const DIARY_MEDIA_DIRECTORY = 'diary/';
export const DIARY_SANDBOX_MEDIA_DIRECTORY = 'diary-sandbox/';
export const CALL_AUDIO_DIRECTORY = 'tracker-calls/';
export const MEETING_MEDIA_DIRECTORY = 'tracker-meetings/';
export const SANDBOX_MEDIA_DIRECTORY = 'sandbox-media/';
export const CALL_AUDIO_SANDBOX_DIRECTORY = 'sandbox-media/tracker-calls/';
export const MEETING_MEDIA_SANDBOX_DIRECTORY = 'sandbox-media/tracker-meetings/';
export const TIMER_BACKGROUND_DIRECTORY = 'timer-background/';
export const WIDGET_BACKGROUND_DIRECTORY = 'widget-background/';
export const WIDGET_BACKGROUND_SANDBOX_DIRECTORY = 'widget-background-sandbox/';
/** Пользовательские шрифты дневника: ttf/otf + catalog.json */
export const USER_FONTS_DIRECTORY = 'fonts/';

export const USER_MEDIA_DIRECTORIES = [
  DIARY_MEDIA_DIRECTORY,
  DIARY_SANDBOX_MEDIA_DIRECTORY,
  CALL_AUDIO_DIRECTORY,
  MEETING_MEDIA_DIRECTORY,
  CALL_AUDIO_SANDBOX_DIRECTORY,
  MEETING_MEDIA_SANDBOX_DIRECTORY,
  SANDBOX_MEDIA_DIRECTORY,
  TIMER_BACKGROUND_DIRECTORY,
  WIDGET_BACKGROUND_DIRECTORY,
  WIDGET_BACKGROUND_SANDBOX_DIRECTORY,
  USER_FONTS_DIRECTORY,
] as const;
