import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  addMonths,
  format,
  isSameMonth,
  isToday,
  startOfDay,
  subMonths,
} from 'date-fns';
import { ru } from 'date-fns/locale';
import { Feather } from '@expo/vector-icons';

import { getMoodMeta, type TrackerMood } from '@/types/trackers';
import { isDateSelectable } from '@/utils/trackerCalculations';
import { tryParseDateKey } from '@/utils/meetingTime';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

const WEEKDAY_HEADERS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DAY_SIZE = 36;

export type DiaryDayMark = {
  personal?: boolean;
  letter?: boolean;
  personalMood?: TrackerMood;
};

export type DiaryDayMarks = Record<string, DiaryDayMark>;

interface TrackerCalendarProps {
  entryCounts?: Record<string, number>;
  kindMarks?: DiaryDayMarks;
  selectedDate?: string | null;
  onDayPress: (date: Date) => void;
  onTodayPress?: (date: Date) => void;
  allowFutureDays?: boolean;
}

function buildMonthGrid(monthDate: Date): (Date | null)[] {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  const cells: (Date | null)[] = [];

  for (let index = 0; index < startOffset; index += 1) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day));
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

function chunkRows(cells: (Date | null)[]): (Date | null)[][] {
  const rows: (Date | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) {
    rows.push(cells.slice(index, index + 7));
  }
  return rows;
}

function entryDotCount(count: number): number {
  if (count <= 0) {
    return 0;
  }
  return count >= 3 ? 3 : count;
}

function entryDotLabel(count: number): string | null {
  if (count > 3) {
    return '3+';
  }
  return null;
}

function personalDayDotColor(mood: TrackerMood | undefined, fallback: string): string {
  if (!mood) {
    return fallback;
  }
  return getMoodMeta(mood)?.color ?? fallback;
}

export function TrackerCalendar({
  entryCounts,
  kindMarks,
  selectedDate,
  onDayPress,
  onTodayPress,
  allowFutureDays = false,
}: TrackerCalendarProps) {
  const theme = useAppTheme();
  const [visibleMonth, setVisibleMonth] = useState(() => startOfDay(new Date()));
  const rows = useMemo(() => chunkRows(buildMonthGrid(visibleMonth)), [visibleMonth]);
  const showingCurrentMonth = isSameMonth(visibleMonth, new Date());

  useEffect(() => {
    if (!selectedDate) {
      return;
    }

    const parsed = tryParseDateKey(selectedDate);
    if (!parsed) {
      return;
    }
    const next = startOfDay(parsed);
    setVisibleMonth((current) => (isSameMonth(current, next) ? current : next));
  }, [selectedDate]);

  const goToToday = () => {
    const today = startOfDay(new Date());
    setVisibleMonth(today);
    onTodayPress?.(today);
  };

  const monthLabel = format(visibleMonth, 'LLLL yyyy', { locale: ru });
  const capitalizedMonthLabel = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  return (
    <View style={[styles.container, { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border }]}>
      <View style={styles.header}>
        <Pressable
          style={styles.navButton}
          onPress={() => setVisibleMonth((current) => subMonths(current, 1))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Предыдущий месяц"
        >
          <Feather name="chevron-left" size={22} color={theme.text.primary} />
        </Pressable>

        <View style={styles.monthBlock}>
          <Text style={[styles.monthLabel, { color: theme.text.primary }]}>{capitalizedMonthLabel}</Text>
        </View>

        <Pressable
          style={styles.navButton}
          onPress={() => setVisibleMonth((current) => addMonths(current, 1))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Следующий месяц"
        >
          <Feather name="chevron-right" size={22} color={theme.text.primary} />
        </Pressable>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAY_HEADERS.map((label) => (
          <View key={label} style={styles.weekdayCell}>
            <Text style={[styles.weekdayLabel, { color: theme.text.secondary }]}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {rows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.weekRow}>
            {row.map((date, cellIndex) => {
              if (!date) {
                return <View key={`empty-${rowIndex}-${cellIndex}`} style={styles.dayCell} />;
              }

              const dateKey = format(date, 'yyyy-MM-dd');
              const selectable = isDateSelectable(date, allowFutureDays);
              const selected = selectedDate === dateKey;
              const today = isToday(date);
              const inCurrentMonth = isSameMonth(date, visibleMonth);
              const kindDots = kindMarks?.[dateKey];
              const trackerCount = entryCounts?.[dateKey] ?? 0;
              const trackerDots = entryDotCount(trackerCount);
              const trackerOverflow = entryDotLabel(trackerCount);

              return (
                <Pressable
                  key={dateKey}
                  style={styles.dayCell}
                  disabled={!selectable}
                  onPress={() => onDayPress(date)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !selectable, selected }}
                  accessibilityLabel={format(date, 'd MMMM', { locale: ru })}
                  accessibilityHint={
                    !selectable
                      ? 'Будущий день для звонков закрыт'
                      : trackerCount > 0
                        ? `Записей: ${trackerCount}`
                        : undefined
                  }
                >
                  <View
                    style={[
                      styles.dayCircle,
                      selected && { backgroundColor: theme.text.primary },
                      today && !selected && { borderWidth: 1, borderColor: theme.text.accent },
                      !selectable && styles.dayCircleDisabled,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        { color: theme.text.primary },
                        !inCurrentMonth && { color: theme.text.secondary },
                        selected && { color: theme.background.start, fontFamily: typography.fontFamily.sansBold },
                        !selectable && { color: theme.text.secondary },
                        today && !selected && styles.dayTextToday,
                      ]}
                    >
                      {format(date, 'd')}
                    </Text>
                  </View>
                  {kindMarks ? (
                    <View style={styles.dotsRow}>
                      {kindDots?.personal ? (
                        <View
                          style={[
                            styles.dot,
                            {
                              backgroundColor: personalDayDotColor(kindDots.personalMood, theme.text.primary),
                            },
                          ]}
                        />
                      ) : null}
                      {kindDots?.letter ? (
                        <View style={[styles.dot, { backgroundColor: theme.text.accent }]} />
                      ) : null}
                    </View>
                  ) : (
                    <View style={styles.dotsRow}>
                      {Array.from({ length: trackerDots }, (_, index) => (
                        <View key={index} style={[styles.dot, { backgroundColor: theme.text.accent }]} />
                      ))}
                      {trackerOverflow ? (
                        <Text style={[styles.overflowLabel, { color: theme.text.accent }]}>{trackerOverflow}</Text>
                      ) : null}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {kindMarks ? null : (
        <Text style={[styles.legend, { color: theme.text.secondary }]}>
          Точка — запись за день. Больше трёх записей отмечается как 3+.
        </Text>
      )}
      {showingCurrentMonth ? null : (
        <Pressable
          style={styles.todayFooter}
          onPress={goToToday}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Сегодня"
        >
          <Text style={[styles.todayButton, { color: theme.text.accent }]}>Сегодня</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 4,
    padding: 16,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthBlock: {
    alignItems: 'center',
  },
  monthLabel: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  todayFooter: {
    alignSelf: 'flex-end',
    marginTop: 8,
  },
  todayButton: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  grid: {
    gap: 1,
  },
  weekRow: {
    flexDirection: 'row',
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: DAY_SIZE + 10,
  },
  dayCircle: {
    width: DAY_SIZE,
    height: DAY_SIZE,
    borderRadius: DAY_SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleDisabled: {
    opacity: 0.35,
  },
  dayText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  dayTextToday: {
    fontFamily: typography.fontFamily.sansBold,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 10,
    marginTop: 0,
    minWidth: DAY_SIZE,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 4,
  },
  overflowLabel: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 9,
    lineHeight: 10,
  },
  legend: {
    marginTop: 8,
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    textAlign: 'center',
  },
});
