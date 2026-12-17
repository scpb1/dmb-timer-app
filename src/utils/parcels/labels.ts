import type {
  ParcelEntry,
  ParcelKind,
  ParcelKindFilter,
  ParcelStatus,
  ParcelStatusFilter,
} from '@/types/parcels';

import { formatParcelDate } from '@/utils/parcels/dates';
import type { ParcelTimelineItem } from '@/utils/parcels/types';

export function byParcelKind<T>(kind: ParcelKind, handover: T, parcel: T): T {
  return kind === 'handover' ? handover : parcel;
}

const SENT_VERB = (kind: ParcelKind) => byParcelKind(kind, 'Отнесла', 'Отправила');
const RECEIVED_VERB = (kind: ParcelKind) => byParcelKind(kind, 'Принял', 'Дошла');

export function parcelKindLabel(kind: ParcelKind): string {
  return byParcelKind(kind, 'Передачка', 'Посылка');
}

export function parcelKindHint(kind: ParcelKind): string {
  return byParcelKind(kind, 'Отнести в часть', 'Отправить почтой');
}

export function parcelStatusLabel(kind: ParcelKind, status: ParcelStatus): string {
  if (status === 'packing') {
    return 'Собираю';
  }
  if (status === 'sent') {
    return SENT_VERB(kind);
  }
  return RECEIVED_VERB(kind);
}

export function parcelStatusFilterLabel(status: ParcelStatus): string {
  if (status === 'packing') {
    return 'Собираю';
  }
  if (status === 'sent') {
    return 'В пути';
  }
  return 'Дошли';
}

export function parcelAdvanceActionLabel(kind: ParcelKind, status: ParcelStatus): string | null {
  if (status === 'packing') {
    return byParcelKind(kind, 'Отметить, что отнесла', 'Отметить отправленной');
  }
  if (status === 'sent') {
    return byParcelKind(kind, 'Отметить, что принял', 'Отметить, что дошла');
  }
  return null;
}

export function nextParcelStatus(status: ParcelStatus): ParcelStatus | null {
  if (status === 'packing') {
    return 'sent';
  }
  if (status === 'sent') {
    return 'received';
  }
  return null;
}

export function parcelCardTitle(entry: ParcelEntry): string {
  const title = entry.title?.trim();
  if (title) {
    return title;
  }
  return entry.contents.trim() || parcelKindLabel(entry.kind);
}

export function parcelCardSubtitle(entry: ParcelEntry): string | null {
  const title = entry.title?.trim();
  const contents = entry.contents.trim();
  if (title && contents && contents !== title) {
    return contents;
  }
  return null;
}

export function parcelCardDateLine(entry: ParcelEntry): string {
  if (entry.status === 'received' && entry.receivedDate) {
    return `${RECEIVED_VERB(entry.kind)} ${formatParcelDate(entry.receivedDate)}`;
  }
  if (entry.status === 'sent' && entry.sentDate) {
    return `${SENT_VERB(entry.kind)} ${formatParcelDate(entry.sentDate)}`;
  }
  return `Собираю с ${formatParcelDate(entry.packingDate)}`;
}

export function parcelTimeline(entry: ParcelEntry): ParcelTimelineItem[] {
  return [
    { key: 'packing', label: 'Начала собирать', dateKey: entry.packingDate },
    { key: 'sent', label: SENT_VERB(entry.kind), dateKey: entry.sentDate },
    { key: 'received', label: RECEIVED_VERB(entry.kind), dateKey: entry.receivedDate },
  ];
}

const EMPTY_BY_KIND_AND_STATUS: Record<`${ParcelKind}:${ParcelStatus}`, string> = {
  'parcel:packing': 'Нет посылок, которые сейчас собираете. Нажмите «+», чтобы начать.',
  'handover:packing': 'Нет передачек в сборе. Нажмите «+», чтобы начать.',
  'parcel:sent': 'Нет посылок в пути.',
  'handover:sent': 'Нет передачек, которые уже отнесли, но ещё не приняли.',
  'parcel:received': 'Пока ни одна посылка не отмечена как дошедшая.',
  'handover:received': 'Пока ни одна передачка не отмечена как принятая.',
};

const EMPTY_BY_KIND: Record<ParcelKind, string> = {
  parcel: 'Нет посылок. Нажмите «+», чтобы записать первую.',
  handover: 'Нет передачек. Нажмите «+», чтобы записать первую.',
};

const EMPTY_BY_STATUS: Record<ParcelStatus, string> = {
  packing: 'Сейчас ничего не собираете. Нажмите «+», чтобы начать.',
  sent: 'Ничего не в пути.',
  received: 'Пока ничего не отмечено как дошедшее.',
};

export function parcelEmptyMessage(
  kindFilter: ParcelKindFilter,
  statusFilter: ParcelStatusFilter,
): string {
  if (kindFilter !== 'all' && statusFilter !== 'all') {
    return EMPTY_BY_KIND_AND_STATUS[`${kindFilter}:${statusFilter}`];
  }
  if (kindFilter !== 'all') {
    return EMPTY_BY_KIND[kindFilter];
  }
  if (statusFilter !== 'all') {
    return EMPTY_BY_STATUS[statusFilter];
  }
  return 'Пока ничего не ушло. Нажмите «+», чтобы записать первую посылку или передачку.';
}
