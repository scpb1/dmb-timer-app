import { randomUUID } from 'node:crypto';

import { currentUser, girlName, isPrivateChat, takePrivateCallback } from './actors';
import type { BotContext } from './context';
import { resetStep } from './context';
import {
  EVENT_NAME_MAX_LENGTH,
  buildDisplayEvents,
  catalogDate,
  defaultEventNames,
  findKnownEvent,
  isBetweenService,
  isBuiltinEventName,
  listableKnownEvents,
  parseEventWhen,
  sameEventName,
  savedEventDate,
  type DisplayEvent,
  type SavedEvent,
} from './events';
import {
  eventBackKeyboard,
  eventCatalogKeyboard,
  eventsKeyboard,
  mainKeyboard,
  unknownEventKeyboard,
} from './keyboards';
import { deleteMessages, forgetDeleteList, replyHtmlParts } from './messaging';
import { fromIsoDay } from './progress';
import { hasServiceDates, type DatedUser } from './serviceUser';
import { saveUser, type UserRecord } from './store';
import * as copy from './texts';
import { zonedToday } from './time';

type EventWhen = NonNullable<ReturnType<typeof parseEventWhen>>;

export function removableEvents(user: UserRecord): DisplayEvent[] {
  const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
  const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
  return buildDisplayEvents(user.events, enlistment, demobilization, zonedToday(user.timeZone)).filter(
    (event) => event.removable,
  );
}

export async function replyEvents(ctx: BotContext, user: UserRecord | undefined): Promise<void> {
  if (!user) {
    return;
  }
  await replyHtmlParts(ctx, copy.eventsMessages(user), eventsKeyboard());
}

export async function showDeleteList(ctx: BotContext, user: UserRecord): Promise<void> {
  const events = removableEvents(user);
  if (events.length === 0) {
    await forgetDeleteList(ctx);
    if (ctx.session.step === 'event_delete') {
      resetStep(ctx);
    }
    await ctx.reply(copy.nothingToDelete(await girlName(ctx)));
    return;
  }
  await forgetDeleteList(ctx);
  ctx.session.step = 'event_delete';
  ctx.session.pendingEventName = undefined;
  const ids = await replyHtmlParts(
    ctx,
    copy.deleteEventsMessages(events, zonedToday(user.timeZone)),
    eventBackKeyboard(),
  );
  ctx.session.deleteMessageIds = ids;
}

export async function showKnownCatalog(ctx: BotContext): Promise<void> {
  ctx.session.step = 'event_pick';
  ctx.session.pendingEventName = undefined;
  await replyHtmlParts(ctx, copy.knownEventsMessages(), eventCatalogKeyboard());
}

async function rejectWithoutDates(ctx: BotContext): Promise<void> {
  resetStep(ctx);
  await ctx.reply(copy.needServiceDates(await girlName(ctx)), { reply_markup: mainKeyboard() });
}

export async function addKnownEvent(ctx: BotContext, user: UserRecord, rawName: string): Promise<void> {
  const known = findKnownEvent(rawName);
  if (!known) {
    await ctx.reply(copy.unknownEvent(await girlName(ctx)), { reply_markup: unknownEventKeyboard() });
    return;
  }
  if (!hasServiceDates(user)) {
    await rejectWithoutDates(ctx);
    return;
  }

  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  if (!enlistment || !demobilization) {
    await rejectWithoutDates(ctx);
    return;
  }
  const alreadyDefault = defaultEventNames(enlistment, demobilization).some((name) =>
    sameEventName(name, known.name),
  );
  const alreadyAdded =
    user.events.addedCatalogIds.includes(known.id) ||
    user.events.customEvents.some((event) => sameEventName(event.name, known.name));
  if (alreadyDefault || alreadyAdded) {
    await ctx.reply(copy.eventAlreadyThere(known.name));
    return;
  }
  if (known.kind === 'ask') {
    ctx.session.step = 'event_date';
    ctx.session.pendingEventName = known.name;
    await ctx.reply(copy.askKnownEventDate(known.name), { reply_markup: eventBackKeyboard() });
    return;
  }

  const date = catalogDate(known, enlistment, demobilization);
  if (!date || !isBetweenService(date, enlistment, demobilization)) {
    await ctx.reply(copy.eventOutsideService(await girlName(ctx)));
    return;
  }

  const next = await saveUser({
    ...user,
    events: {
      ...user.events,
      addedCatalogIds: [...user.events.addedCatalogIds, known.id],
    },
  });
  resetStep(ctx);
  await ctx.reply(copy.eventAdded(known.name), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next);
}

async function storeSavedEvent(ctx: BotContext, user: UserRecord, name: string, when: EventWhen): Promise<void> {
  if (!hasServiceDates(user)) {
    await rejectWithoutDates(ctx);
    return;
  }

  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  if (!enlistment || !demobilization) {
    await rejectWithoutDates(ctx);
    return;
  }
  if (user.events.customEvents.length >= 100) {
    await ctx.reply(copy.tooManyCustomEvents(), { reply_markup: eventBackKeyboard() });
    return;
  }
  const duplicate = user.events.customEvents.some((event) => {
    if (!sameEventName(event.name, name) || event.kind !== when.kind) {
      return false;
    }
    if (when.kind === 'date') {
      return event.date === when.date;
    }
    return event.days === when.days;
  });
  if (duplicate) {
    await ctx.reply(copy.duplicateCustomEvent(), { reply_markup: eventBackKeyboard() });
    return;
  }
  const saved: SavedEvent = {
    id: randomUUID(),
    name,
    kind: when.kind,
    days: when.kind === 'date' ? undefined : when.days,
    date: when.kind === 'date' ? when.date : undefined,
  };
  const date = savedEventDate(saved, enlistment, demobilization);
  if (!date || !isBetweenService(date, enlistment, demobilization)) {
    await ctx.reply(copy.eventOutsideService(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }

  const next = await saveUser({
    ...user,
    events: {
      ...user.events,
      customEvents: [...user.events.customEvents, saved],
    },
  });
  resetStep(ctx);
  await ctx.reply(copy.eventAdded(name), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next);
}

export async function saveCustomEvent(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    await ctx.reply(copy.askCustomEvent(), {
      parse_mode: 'HTML',
      reply_markup: eventBackKeyboard(),
    });
    return;
  }
  const name = lines[0];
  const when = parseEventWhen(lines.slice(1).join(' '));
  if (!name || name.length > EVENT_NAME_MAX_LENGTH || !when) {
    await ctx.reply(copy.badEventInput(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  await storeSavedEvent(ctx, user, name, when);
}

export async function saveKnownDate(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const name = ctx.session.pendingEventName?.trim();
  const when = parseEventWhen(text);
  if (!name || name.length > EVENT_NAME_MAX_LENGTH || !when) {
    await ctx.reply(copy.badEventInput(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  await storeSavedEvent(ctx, user, name, when);
}

export async function handleDeleteChoice(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const events = removableEvents(user);
  const numbers = copy.parseEventNumbers(text);
  if (!numbers || events.length === 0 || numbers.some((number) => number > events.length)) {
    await ctx.reply(copy.badEventNumbers(await girlName(ctx)));
    return;
  }

  const chosen = numbers.map((number) => events[number - 1]);
  const ids = new Set(chosen.map((event) => event.id));
  const next = await saveUser({
    ...user,
    events: {
      addedCatalogIds: user.events.addedCatalogIds.filter((id) => !ids.has(id)),
      customEvents: user.events.customEvents.filter((item) => !ids.has(item.id)),
    },
  });
  const listIds = ctx.session.deleteMessageIds ?? [];
  resetStep(ctx);
  await ctx.reply(copy.eventsRemoved(chosen.map((event) => event.name)), {
    reply_markup: mainKeyboard(),
  });
  await deleteMessages(ctx, listIds);
  await replyEvents(ctx, next);
}

function catalogIdsToAdd(user: DatedUser): string[] {
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  if (!enlistment || !demobilization) {
    return [];
  }
  const defaultNames = defaultEventNames(enlistment, demobilization);
  const addedIds = new Set(user.events.addedCatalogIds);
  const customNames = user.events.customEvents.map((event) => event.name);
  const toAdd: string[] = [];

  for (const known of listableKnownEvents()) {
    if (known.kind === 'ask' || addedIds.has(known.id) || isBuiltinEventName(known.name)) {
      continue;
    }
    if (defaultNames.some((name) => sameEventName(name, known.name))) {
      continue;
    }
    if (customNames.some((name) => sameEventName(name, known.name))) {
      continue;
    }
    const date = catalogDate(known, enlistment, demobilization);
    if (!date || !isBetweenService(date, enlistment, demobilization)) {
      continue;
    }
    toAdd.push(known.id);
    addedIds.add(known.id);
  }
  return toAdd;
}

export async function onHolidaysCommand(ctx: BotContext): Promise<void> {
  if (!isPrivateChat(ctx.chat)) {
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await replyEvents(ctx, await currentUser(ctx));
}

export async function onEventAdd(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await forgetDeleteList(ctx);
  ctx.session.step = 'event_custom';
  ctx.session.pendingEventName = undefined;
  await ctx.reply(copy.askCustomEvent(), {
    parse_mode: 'HTML',
    reply_markup: eventBackKeyboard(),
  });
}

export async function onEventCatalog(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await forgetDeleteList(ctx);
  await showKnownCatalog(ctx);
}

export async function onEventAddAll(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  if (!hasServiceDates(user)) {
    await rejectWithoutDates(ctx);
    return;
  }

  const toAdd = catalogIdsToAdd(user);
  await forgetDeleteList(ctx);
  if (toAdd.length === 0) {
    await ctx.reply(copy.eventsAllNone());
    await replyEvents(ctx, user);
    return;
  }

  const next = await saveUser({
    ...user,
    events: {
      ...user.events,
      addedCatalogIds: [...user.events.addedCatalogIds, ...toAdd],
    },
  });
  resetStep(ctx);
  await ctx.reply(copy.eventsAllAdded(toAdd.length), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next);
}

export async function onEventDelete(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  await showDeleteList(ctx, user);
}

export async function onEventBack(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  await forgetDeleteList(ctx);
  resetStep(ctx);
  await replyEvents(ctx, await currentUser(ctx));
}

export async function showPrivateNearest(ctx: BotContext): Promise<void> {
  const user = await currentUser(ctx);
  if (!user || !hasServiceDates(user)) {
    await ctx.reply(copy.needDates(await girlName(ctx)), { reply_markup: mainKeyboard() });
    return;
  }
  const line = copy.nearestEventMessage(user);
  if (!line) {
    await ctx.reply(copy.groupNoNearestEvent(), { parse_mode: 'HTML', reply_markup: mainKeyboard() });
    return;
  }
  await ctx.reply(line, { parse_mode: 'HTML', reply_markup: mainKeyboard() });
}
