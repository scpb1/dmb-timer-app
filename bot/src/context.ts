import type { Context, SessionFlavor } from 'grammy';

import type { FeedbackKind, UserRecord } from './store';

export type Step =
  | 'none'
  | 'enlistment'
  | 'demobilization'
  | 'feedback_text'
  | 'event_pick'
  | 'event_custom'
  | 'event_date'
  | 'event_delete'
  | 'event_delete_confirm'
  | 'event_edit'
  | 'event_edit_value'
  | 'names'
  | 'service_dates'
  | 'timezone';

export type TimezoneSource = 'registration' | 'settings';

export interface SessionData {
  step: Step;
  feedbackKind?: FeedbackKind;
  pendingEventName?: string;
  pendingCatalogId?: string;
  pendingEnlistment?: string;
  pendingEditEventId?: string;
  pendingDeleteNumbers?: number[];
  pendingCatalogStartId?: string;
  deleteMessageIds?: number[];
  /** После «Проверить подписку»: даты, пояс, затем имена */
  subOnboarding?: boolean;
  timezoneSource?: TimezoneSource;
}

export type BotContext = Context & SessionFlavor<SessionData>;

export function emptySession(): SessionData {
  return { step: 'none' };
}

export function displayName(ctx: BotContext): string {
  return ctx.from?.first_name?.trim() || 'друг';
}

export function resetStep(ctx: BotContext): void {
  ctx.session.step = 'none';
  ctx.session.feedbackKind = undefined;
  ctx.session.pendingEventName = undefined;
  ctx.session.pendingCatalogId = undefined;
  ctx.session.pendingEnlistment = undefined;
  ctx.session.pendingEditEventId = undefined;
  ctx.session.pendingDeleteNumbers = undefined;
  ctx.session.pendingCatalogStartId = undefined;
  ctx.session.deleteMessageIds = undefined;
  ctx.session.subOnboarding = undefined;
  ctx.session.timezoneSource = undefined;
}

export function needsNames(user: UserRecord): boolean {
  return !user.userName?.trim() || !user.partnerName?.trim();
}
