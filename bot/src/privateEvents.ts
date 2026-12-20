import { randomUUID } from 'node:crypto';

import { currentUser, girlName, isPrivateChat, takePrivateCallback, touchUser } from './actors';
import type { BotContext } from './context';
import { resetStep } from './context';
import {
  ANCHOR_EVENT_IDS,
  CUSTOM_EVENTS_MAX,
  EVENT_NAME_MAX_LENGTH,
  GRADUATION_EVENT_ID,
  OATH_EVENT_ID,
  askEventsOutsideSpan,
  availableCatalogEvents,
  buildDisplayEvents,
  catalogDate,
  catalogDateFits,
  customEventsOutsideSpan,
  findKnownEvent,
  findKnownEventById,
  isAskCatalogEvent,
  isCatalogEnabled,
  isOnServiceSpan,
  parseEventWhen,
  sameEventName,
  savedEventDate,
  withCatalogDisabled,
  withCatalogEnabled,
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
import { fromIsoDay, toIsoDay } from './progress';
import { hasServiceDates, type DatedUser } from './serviceUser';
import { getUser, updateUser, type UserRecord } from './store';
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

function editableEvents(user: UserRecord): SavedEvent[] {
  return user.events.customEvents;
}

export async function replyEvents(ctx: BotContext, user: UserRecord | undefined): Promise<void> {
  const current = user ?? (await touchUser(ctx));
  if (!current) {
    await ctx.reply(copy.needDates(await girlName(ctx)), { reply_markup: mainKeyboard() });
    return;
  }
  await replyHtmlParts(ctx, copy.eventsMessages(current), eventsKeyboard());
}

export async function replyEventsOutsideSpan(ctx: BotContext, user: UserRecord): Promise<void> {
  const enlistment = user.enlistmentDate ? fromIsoDay(user.enlistmentDate) : null;
  const demobilization = user.demobilizationDate ? fromIsoDay(user.demobilizationDate) : null;
  const names = [
    ...customEventsOutsideSpan(user.events, enlistment, demobilization).map((event) => event.name),
    ...askEventsOutsideSpan(user.events, enlistment, demobilization).map((event) => event.name),
  ];
  if (names.length === 0) {
    return;
  }
  await ctx.reply(copy.eventsOutsideNewSpan(names));
}

export async function showDeleteList(ctx: BotContext, user: UserRecord): Promise<void> {
  const events = removableEvents(user);
  if (events.length === 0) {
    await forgetDeleteList(ctx);
    if (ctx.session.step === 'event_delete' || ctx.session.step === 'event_delete_confirm') {
      resetStep(ctx);
    }
    await ctx.reply(copy.nothingToDelete(await girlName(ctx)));
    return;
  }
  await forgetDeleteList(ctx);
  ctx.session.step = 'event_delete';
  ctx.session.pendingEventName = undefined;
  ctx.session.pendingCatalogId = undefined;
  ctx.session.pendingDeleteNumbers = undefined;
  const ids = await replyHtmlParts(
    ctx,
    copy.deleteEventsMessages(events, zonedToday(user.timeZone)),
    eventBackKeyboard(),
  );
  ctx.session.deleteMessageIds = ids;
}

function botUsername(ctx: BotContext): string | undefined {
  return ctx.me.username || undefined;
}

export async function showKnownCatalog(ctx: BotContext): Promise<void> {
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  if (!hasServiceDates(user)) {
    await rejectWithoutDates(ctx);
    return;
  }
  ctx.session.step = 'event_pick';
  ctx.session.pendingEventName = undefined;
  ctx.session.pendingCatalogId = undefined;
  const oath = findKnownEventById(OATH_EVENT_ID);
  const graduation = findKnownEventById(GRADUATION_EVENT_ID);
  await replyHtmlParts(
    ctx,
    copy.knownEventsMessages(user, botUsername(ctx)),
    eventCatalogKeyboard({
      showOath: Boolean(oath && !isCatalogEnabled(oath, user.events)),
      showGraduation: Boolean(graduation && !isCatalogEnabled(graduation, user.events)),
    }),
  );
}

async function rejectWithoutDates(ctx: BotContext): Promise<void> {
  resetStep(ctx);
  await ctx.reply(copy.needServiceDates(await girlName(ctx)), { reply_markup: mainKeyboard() });
}

async function freshUser(user: UserRecord): Promise<UserRecord> {
  return (await getUser(user.telegramId)) ?? user;
}

export async function addKnownEvent(ctx: BotContext, user: UserRecord, rawName: string): Promise<void> {
  const numbers = copy.parseEventNumbers(rawName);
  if (numbers) {
    await addCatalogEventsByNumbers(ctx, user, numbers);
    return;
  }
  const known = findKnownEvent(rawName);
  if (!known) {
    await ctx.reply(copy.unknownEvent(await girlName(ctx)), { reply_markup: unknownEventKeyboard() });
    return;
  }
  await addKnownEventById(ctx, user, known.id);
}

export async function addKnownEventById(ctx: BotContext, user: UserRecord, rawId: string): Promise<void> {
  const known = findKnownEventById(rawId);
  if (!known) {
    await ctx.reply(copy.unknownEvent(await girlName(ctx)), { reply_markup: unknownEventKeyboard() });
    return;
  }
  const live = await freshUser(user);
  if (!hasServiceDates(live)) {
    await rejectWithoutDates(ctx);
    return;
  }

  const enlistment = fromIsoDay(live.enlistmentDate);
  const demobilization = fromIsoDay(live.demobilizationDate);
  if (!enlistment || !demobilization) {
    await rejectWithoutDates(ctx);
    return;
  }
  if (isCatalogEnabled(known, live.events)) {
    await ctx.reply(copy.eventAlreadyThere(known.name));
    return;
  }
  if (live.events.customEvents.some((event) => sameEventName(event.name, known.name))) {
    await ctx.reply(copy.eventAlreadyThere(known.name));
    return;
  }
  if (isAskCatalogEvent(known)) {
    ctx.session.step = 'event_date';
    ctx.session.pendingEventName = known.name;
    ctx.session.pendingCatalogId = known.id;
    await ctx.reply(copy.askKnownEventDate(known.name), { reply_markup: eventBackKeyboard() });
    return;
  }

  const date = catalogDate(known, enlistment, demobilization);
  if (!date || !catalogDateFits(known, date, enlistment, demobilization)) {
    await ctx.reply(copy.eventOutsideService(await girlName(ctx)));
    return;
  }

  const next = await updateUser(live.telegramId, (current) => ({
    ...current,
    events: withCatalogEnabled(current.events, known.id),
  }));
  resetStep(ctx);
  await ctx.reply(copy.eventAdded(known.name), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next ?? live);
}

async function addCatalogEventsByNumbers(ctx: BotContext, user: UserRecord, numbers: number[]): Promise<void> {
  const live = await freshUser(user);
  if (!hasServiceDates(live)) {
    await rejectWithoutDates(ctx);
    return;
  }
  const enlistment = fromIsoDay(live.enlistmentDate);
  const demobilization = fromIsoDay(live.demobilizationDate);
  if (!enlistment || !demobilization) {
    await rejectWithoutDates(ctx);
    return;
  }
  const catalog = availableCatalogEvents(live.events, enlistment, demobilization);
  if (catalog.length === 0 || numbers.some((number) => number > catalog.length)) {
    await ctx.reply(copy.badEventNumbers(await girlName(ctx)));
    return;
  }
  const chosen = numbers
    .map((number) => catalog[number - 1])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const toAdd = chosen.filter((item) => {
    if (isCatalogEnabled(item, live.events)) {
      return false;
    }
    if (live.events.customEvents.some((event) => sameEventName(event.name, item.name))) {
      return false;
    }
    const date = catalogDate(item, enlistment, demobilization);
    return Boolean(date && catalogDateFits(item, date, enlistment, demobilization));
  });
  if (toAdd.length === 0) {
    const already = chosen.find(
      (item) =>
        isCatalogEnabled(item, live.events) ||
        live.events.customEvents.some((event) => sameEventName(event.name, item.name)),
    );
    if (already) {
      await ctx.reply(copy.eventAlreadyThere(already.name));
      return;
    }
    await ctx.reply(copy.eventOutsideService(await girlName(ctx)));
    return;
  }
  const next = await updateUser(live.telegramId, (current) => {
    let events = current.events;
    for (const item of toAdd) {
      events = withCatalogEnabled(events, item.id);
    }
    return { ...current, events };
  });
  resetStep(ctx);
  await ctx.reply(copy.eventsAdded(toAdd.map((item) => item.name)), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next ?? live);
}

function visibleNameTaken(user: UserRecord, name: string, skipId?: string): boolean {
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  return buildDisplayEvents(user.events, enlistment, demobilization, zonedToday(user.timeZone)).some(
    (event) => event.id !== skipId && sameEventName(event.name, name),
  );
}

async function storeSavedEvent(
  ctx: BotContext,
  user: UserRecord,
  name: string,
  when: EventWhen,
  replaceId?: string,
): Promise<void> {
  const live = await freshUser(user);
  if (!hasServiceDates(live)) {
    await rejectWithoutDates(ctx);
    return;
  }

  const enlistment = fromIsoDay(live.enlistmentDate);
  const demobilization = fromIsoDay(live.demobilizationDate);
  if (!enlistment || !demobilization) {
    await rejectWithoutDates(ctx);
    return;
  }
  if (!replaceId && live.events.customEvents.length >= CUSTOM_EVENTS_MAX) {
    await ctx.reply(copy.tooManyCustomEvents(), { reply_markup: eventBackKeyboard() });
    return;
  }
  if (visibleNameTaken(live, name, replaceId)) {
    await ctx.reply(copy.duplicateCustomEvent(), { reply_markup: eventBackKeyboard() });
    return;
  }
  const saved: SavedEvent = {
    id: replaceId ?? randomUUID(),
    name,
    kind: when.kind,
    days: when.kind === 'date' ? undefined : when.days,
    date: when.kind === 'date' ? when.date : undefined,
  };
  const date = savedEventDate(saved, enlistment, demobilization);
  if (!date) {
    await ctx.reply(copy.eventDateUnresolved(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  if (!isOnServiceSpan(date, enlistment, demobilization)) {
    await ctx.reply(copy.eventOutsideService(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }

  const next = await updateUser(live.telegramId, (current) => ({
    ...current,
    events: {
      ...current.events,
      customEvents: replaceId
        ? current.events.customEvents.map((item) => (item.id === replaceId ? saved : item))
        : [...current.events.customEvents, saved],
    },
  }));
  resetStep(ctx);
  await ctx.reply(replaceId ? copy.eventEdited(name) : copy.eventAdded(name), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next ?? live);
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
  const catalogId = ctx.session.pendingCatalogId?.trim();
  const name = ctx.session.pendingEventName?.trim();
  const when = parseEventWhen(text);
  if (!name || name.length > EVENT_NAME_MAX_LENGTH || !when || when.kind !== 'date') {
    await ctx.reply(copy.badEventInput(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  if (!catalogId) {
    await storeSavedEvent(ctx, user, name, when);
    return;
  }
  const live = await freshUser(user);
  if (!hasServiceDates(live)) {
    await rejectWithoutDates(ctx);
    return;
  }
  const enlistment = fromIsoDay(live.enlistmentDate);
  const demobilization = fromIsoDay(live.demobilizationDate);
  if (!enlistment || !demobilization) {
    await rejectWithoutDates(ctx);
    return;
  }
  const date = fromIsoDay(when.date);
  if (!date) {
    await ctx.reply(copy.eventDateUnresolved(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  if (!isOnServiceSpan(date, enlistment, demobilization)) {
    await ctx.reply(copy.eventOutsideService(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  const next = await updateUser(live.telegramId, (current) => ({
    ...current,
    events: withCatalogEnabled(current.events, catalogId, when.date),
  }));
  resetStep(ctx);
  await ctx.reply(copy.eventAdded(name), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next ?? live);
}

export async function handleDeleteChoice(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const events = removableEvents(user);
  const numbers = copy.parseEventNumbers(text);
  if (!numbers || events.length === 0 || numbers.some((number) => number > events.length)) {
    await ctx.reply(copy.badEventNumbers(await girlName(ctx)));
    return;
  }
  const chosen = numbers.map((number) => events[number - 1]).filter((event): event is DisplayEvent => Boolean(event));
  ctx.session.step = 'event_delete_confirm';
  ctx.session.pendingDeleteNumbers = numbers;
  await ctx.reply(copy.confirmDeleteEvents(chosen.map((event) => event.name)), {
    reply_markup: eventBackKeyboard(),
  });
}

export async function handleDeleteConfirm(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const answer = text.trim().toLocaleLowerCase('ru');
  if (answer === 'нет' || answer === 'отмена') {
    resetStep(ctx);
    await ctx.reply(copy.deleteCancelled(), { reply_markup: mainKeyboard() });
    await replyEvents(ctx, user);
    return;
  }
  if (answer !== 'да') {
    await ctx.reply('Напиши да или нет');
    return;
  }
  const events = removableEvents(user);
  const numbers = ctx.session.pendingDeleteNumbers ?? [];
  if (numbers.length === 0 || numbers.some((number) => number > events.length)) {
    await showDeleteList(ctx, user);
    return;
  }
  const chosen = numbers.map((number) => events[number - 1]).filter((event): event is DisplayEvent => Boolean(event));
  const ids = new Set(chosen.map((event) => event.id));
  const next = await updateUser(user.telegramId, (current) => {
    let eventsStorage = current.events;
    for (const id of ids) {
      if (findKnownEventById(id) && !ANCHOR_EVENT_IDS.has(id)) {
        eventsStorage = withCatalogDisabled(eventsStorage, id);
      }
    }
    return {
      ...current,
      events: {
        ...eventsStorage,
        customEvents: eventsStorage.customEvents.filter((item) => !ids.has(item.id)),
      },
    };
  });
  const listIds = ctx.session.deleteMessageIds ?? [];
  resetStep(ctx);
  await ctx.reply(copy.eventsRemoved(chosen.map((event) => event.name)), {
    reply_markup: mainKeyboard(),
  });
  await deleteMessages(ctx, listIds);
  await replyEvents(ctx, next ?? user);
}

export async function showEditList(ctx: BotContext, user: UserRecord): Promise<void> {
  const events = removableEvents(user);
  const customIds = new Set(editableEvents(user).map((event) => event.id));
  if (![...customIds].length) {
    await ctx.reply(copy.askEditEventNumber());
    return;
  }
  await forgetDeleteList(ctx);
  ctx.session.step = 'event_edit';
  const ids = await replyHtmlParts(
    ctx,
    copy.deleteEventsMessages(events, zonedToday(user.timeZone)),
    eventBackKeyboard(),
  );
  ctx.session.deleteMessageIds = ids;
  await ctx.reply(copy.askEditEventNumber(), { reply_markup: eventBackKeyboard() });
}

export async function handleEditChoice(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const events = removableEvents(user);
  const numbers = copy.parseEventNumbers(text);
  if (!numbers || numbers.length !== 1 || numbers[0] > events.length) {
    await ctx.reply(copy.badEventNumbers(await girlName(ctx)));
    return;
  }
  const chosen = events[numbers[0] - 1];
  const custom = user.events.customEvents.find((event) => event.id === chosen?.id);
  if (!chosen || !custom) {
    await ctx.reply(copy.askEditEventNumber(), { reply_markup: eventBackKeyboard() });
    return;
  }
  ctx.session.step = 'event_edit_value';
  ctx.session.pendingEditEventId = custom.id;
  ctx.session.pendingEventName = custom.name;
  await ctx.reply(copy.askEditEventValue(custom.name), { reply_markup: eventBackKeyboard() });
}

export async function handleEditValue(ctx: BotContext, user: UserRecord, text: string): Promise<void> {
  const editId = ctx.session.pendingEditEventId;
  const current = user.events.customEvents.find((event) => event.id === editId);
  if (!editId || !current) {
    resetStep(ctx);
    await replyEvents(ctx, user);
    return;
  }
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const when = parseEventWhen(lines.length === 1 ? lines[0] : lines.slice(1).join(' '));
  const name = lines.length === 1 ? current.name : lines[0];
  if (!name || name.length > EVENT_NAME_MAX_LENGTH || !when) {
    await ctx.reply(copy.badEventInput(await girlName(ctx)), { reply_markup: eventBackKeyboard() });
    return;
  }
  await storeSavedEvent(ctx, user, name, when, editId);
}

function catalogIdsToAdd(user: DatedUser): string[] {
  const enlistment = fromIsoDay(user.enlistmentDate);
  const demobilization = fromIsoDay(user.demobilizationDate);
  return availableCatalogEvents(user.events, enlistment, demobilization).map((item) => item.id);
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
  ctx.session.pendingCatalogId = undefined;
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

export async function onEventPickCatalog(ctx: BotContext, rawId: string): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  await forgetDeleteList(ctx);
  await addKnownEventById(ctx, user, rawId);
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

  const live = await freshUser(user);
  const toAdd = hasServiceDates(live) ? catalogIdsToAdd(live) : [];
  await forgetDeleteList(ctx);
  if (toAdd.length === 0) {
    await ctx.reply(copy.eventsAllNone());
    await replyEvents(ctx, live);
    return;
  }

  const next = await updateUser(live.telegramId, (current) => {
    let events = current.events;
    for (const id of toAdd) {
      events = withCatalogEnabled(events, id);
    }
    return { ...current, events };
  });
  resetStep(ctx);
  await ctx.reply(copy.eventsAllAdded(toAdd.length), { reply_markup: mainKeyboard() });
  await replyEvents(ctx, next ?? live);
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

export async function onEventEdit(ctx: BotContext): Promise<void> {
  if (!(await takePrivateCallback(ctx))) {
    return;
  }
  const user = await currentUser(ctx);
  if (!user) {
    return;
  }
  await showEditList(ctx, user);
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
