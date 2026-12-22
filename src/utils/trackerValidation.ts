import { format } from 'date-fns';

import {
  CALL_DURATION_MAX_SECONDS,
  MEETING_PHOTO_LIMIT,
  MEETING_VIDEO_LIMIT,
  TRACKER_IMPRESSIONS_MAX_LENGTH,
  TRACKER_MOOD_LIMIT,
  TRACKER_TITLE_MAX_LENGTH,
  type MeetingMediaItem,
  type TrackerMood,
  normalizeMoods,
} from '@/types/trackers';
import { isDateKey, validateMeetingTimes } from '@/utils/meetingTime';

export function todayDateKey(now: Date = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

export function clipTrackerTitle(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, TRACKER_TITLE_MAX_LENGTH);
}

export function clipTrackerImpressions(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, TRACKER_IMPRESSIONS_MAX_LENGTH);
}

export function clipTrackerMoods(moods?: TrackerMood[]): TrackerMood[] | undefined {
  const normalized = normalizeMoods(moods);
  if (!normalized) {
    return undefined;
  }
  return normalized.slice(0, TRACKER_MOOD_LIMIT);
}

export function validateCallInput(date: string, durationSeconds: number, now: Date = new Date()): string | null {
  if (!isDateKey(date)) {
    return 'Некорректная дата звонка';
  }
  if (date > todayDateKey(now)) {
    return 'Звонок нельзя записать на будущий день';
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 'Длительность звонка должна быть больше 0';
  }
  if (durationSeconds > CALL_DURATION_MAX_SECONDS) {
    return 'Слишком длинный звонок';
  }
  return null;
}

export function validateMeetingInput(
  date: string,
  startTime: string | undefined,
  endTime: string | undefined,
  mediaItems: MeetingMediaItem[] | undefined,
  now: Date = new Date(),
): string | null {
  if (!isDateKey(date)) {
    return 'Некорректная дата встречи';
  }

  const timeError = validateMeetingTimes(date, startTime, endTime, now);
  if (timeError) {
    return timeError;
  }

  const photos = mediaItems?.filter((item) => item.type === 'photo').length ?? 0;
  const videos = mediaItems?.filter((item) => item.type === 'video').length ?? 0;
  if (photos > MEETING_PHOTO_LIMIT) {
    return `Можно прикрепить не больше ${MEETING_PHOTO_LIMIT} фото`;
  }
  if (videos > MEETING_VIDEO_LIMIT) {
    return `Можно прикрепить не больше ${MEETING_VIDEO_LIMIT} видео`;
  }
  return null;
}
