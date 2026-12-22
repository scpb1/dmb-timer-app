/** Временные флаги UI. Логику за ними не удаляем. */
export const FEATURES = {
  /** Виджеты Android: чтение отдельным соединением, запись снимка — isolated на ADDED/DELETED. */
  widgets: true,
  biometrics: false,
  /** Показать вкладку «Магазин» в нижней панели */
  showShopTab: false,
  /** Показать вкладку «Трекеры» в «Ещё» */
  showTrackersTab: false,
  /** Показать вкладку «Посылки» в «Ещё» и напоминания посылок */
  showParcelsTab: false,
  /** Показать вкладку «Опора» в «Ещё» */
  showSupportTab: false,
  /** Показать вкладку «Сантиметр» в «Ещё» */
  showCentimeterTab: false,
  /** Показать вкладку «Пачка» в «Ещё» */
  showPackTab: false,
  /** Показать вкладку «Медали» в «Ещё», поздравление и пуши медалей */
  showMedalsTab: false,
  /** Вместо дневника — заглушка «в разработке» */
  diaryPlaceholder: false,
  /** Переключатели окантовки «Событие» / «Таймер» на фото-фоне */
  showPhotoElementBorderSwitches: false,
  /** Горизонтальные «Плитки» в ленте событий */
  milestonesChipsLayout: false,
  /** Push-напоминания «написать письмо» */
  letterNotifications: false,
  /** Карточка «Книга писем» на экране дневника */
  letterBookHomeEntry: false,
  /** Старые блоки статистики в итогах службы */
  legacySummaryStats: false,
  /** Overlay «Сохранение…» при сохранении дат службы в настройках таймера */
  timerSettingsSaveDatesOverlay: false,
  /** Кнопка «Служба» на экране таймера */
  showServiceButton: false,
} as const;
