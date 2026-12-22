import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';

import { useAppTheme, useColorTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { dateToTimeLabel, isPastMeetingDate, timeLabelToDate } from '@/utils/meetingTime';

interface MeetingTimeRangeInputProps {
  date: string;
  startTime?: string;
  endTime?: string;
  onChangeStart: (value: string | undefined) => void;
  onChangeEnd: (value: string | undefined) => void;
}

interface TimeFieldProps {
  label: string;
  value?: string;
  placeholder: string;
  disabled?: boolean;
  canClear?: boolean;
  onChange: (value: string) => void;
  onClear?: () => void;
}

function TimeField({
  label,
  value,
  placeholder,
  disabled = false,
  canClear = false,
  onChange,
  onClear,
}: TimeFieldProps) {
  const theme = useAppTheme();
  const { theme: selectedTheme } = useColorTheme();
  const [showPicker, setShowPicker] = useState(false);
  const [tempDate, setTempDate] = useState(() => timeLabelToDate(value));

  const openPicker = () => {
    if (disabled) {
      return;
    }

    const initial = timeLabelToDate(value);

    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode: 'time',
        is24Hour: true,
        display: 'default',
        onChange: (event: DateTimePickerEvent, selectedDate?: Date) => {
          if (event.type !== 'set' || !selectedDate) {
            return;
          }
          onChange(dateToTimeLabel(selectedDate));
        },
      });
      return;
    }

    setTempDate(initial);
    setShowPicker(true);
  };

  return (
    <View style={[styles.field, disabled && styles.fieldDisabled]}>
      <Text style={[styles.fieldLabel, { color: theme.text.secondary }]}>{label}</Text>
      <View style={styles.fieldRow}>
        <Pressable
          style={[
            styles.timeButton,
            {
              borderColor: theme.input.border,
              backgroundColor: theme.overlay.fill,
            },
            disabled && styles.timeButtonDisabled,
          ]}
          onPress={openPicker}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
        >
          <Text
            style={[
              styles.timeText,
              { color: value ? theme.text.primary : theme.input.placeholder },
              !value && styles.timePlaceholder,
            ]}
          >
            {value ?? placeholder}
          </Text>
        </Pressable>
        {canClear && value ? (
          <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button" accessibilityLabel="Очистить">
            <Text style={[styles.clearText, { color: theme.text.accent }]}>Сбросить</Text>
          </Pressable>
        ) : null}
      </View>

      {Platform.OS === 'ios' ? (
        <Modal visible={showPicker} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: theme.background.start }]}>
              <View style={[styles.modalHeader, { borderBottomColor: theme.overlay.border }]}>
                <Pressable onPress={() => setShowPicker(false)}>
                  <Text style={[styles.modalAction, { color: theme.text.secondary }]}>Отмена</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    onChange(dateToTimeLabel(tempDate));
                    setShowPicker(false);
                  }}
                >
                  <Text style={[styles.modalAction, styles.modalConfirm, { color: theme.text.accent }]}>
                    Готово
                  </Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={tempDate}
                mode="time"
                display="spinner"
                is24Hour
                themeVariant={selectedTheme.scheme === 'dark' ? 'dark' : 'light'}
                onChange={(_event, selectedDate) => {
                  if (selectedDate) {
                    setTempDate(selectedDate);
                  }
                }}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

export function MeetingTimeRangeInput({
  date,
  startTime,
  endTime,
  onChangeStart,
  onChangeEnd,
}: MeetingTimeRangeInputProps) {
  const theme = useAppTheme();
  const past = isPastMeetingDate(date);
  const endDisabled = !past && !startTime;

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: theme.text.secondary }]}>Время встречи</Text>
      <View style={styles.row}>
        <TimeField
          label="Начало"
          value={startTime}
          placeholder="не указано"
          canClear={!past}
          onChange={onChangeStart}
          onClear={() => {
            onChangeStart(undefined);
            onChangeEnd(undefined);
          }}
        />
        <TimeField
          label="Конец"
          value={endTime}
          placeholder="не указано"
          disabled={endDisabled}
          canClear={!past && Boolean(startTime)}
          onChange={onChangeEnd}
          onClear={() => onChangeEnd(undefined)}
        />
      </View>
      <Text style={[styles.hint, { color: theme.text.secondary }]}>
        {past
          ? 'Для прошедшей встречи укажите начало и конец. Если конец раньше начала, встреча считается через полночь'
          : 'Начало и конец можно не заполнять. Без начала конец недоступен. Конец раньше начала — встреча через полночь'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  label: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  fieldDisabled: {
    opacity: 0.45,
  },
  fieldLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  fieldRow: {
    gap: 6,
  },
  timeButton: {
    borderWidth: 1,
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  timeButtonDisabled: {
    opacity: 0.7,
  },
  timeText: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
  },
  timePlaceholder: {
    fontFamily: typography.fontFamily.sans,
  },
  clearText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
  },
  hint: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 12,
    lineHeight: 16,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  modalContent: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalAction: {
    fontSize: 16,
  },
  modalConfirm: {
    fontWeight: '600',
  },
});
