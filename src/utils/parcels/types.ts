export interface ParcelStatItem {
  label: string;
  value: string;
  subValue?: string;
}

export interface ParcelTimelineItem {
  key: 'packing' | 'sent' | 'received';
  label: string;
  dateKey: string | undefined;
}

export interface ParcelReminderPlan {
  lastDispatchedDate: string | null;
  daysSinceDispatch: number | null;
  overdue: boolean;
  /** Одно утро на текущее молчание. Повторно не ставится, пока не сменятся отправка или срок. */
  fireAt: Date | null;
  /** `yyyy-MM-dd:interval` — от чего считается это молчание. */
  anchorId: string | null;
  /** Утро, когда как раз выходит выбранный срок. */
  dueAt: Date | null;
}

export interface ParcelServiceRange {
  start: Date | null;
  end: Date | null;
}
