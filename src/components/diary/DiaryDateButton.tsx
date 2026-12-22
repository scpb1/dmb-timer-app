import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { format, startOfDay } from 'date-fns';
import { ru } from 'date-fns/locale';

import { useAppTheme } from '@/theme';
import type { ColorTokens } from '@/theme';
import { typography } from '@/theme/typography';

interface DiaryDateButtonProps {
  date: Date;
  onChange: (date: Date) => void;
  maximumDate?: Date;
}

/** Дата записи в шапке: нажатие открывает существующий календарь */
export function DiaryDateButton({ date, onChange, maximumDate }: DiaryDateButtonProps) {
  const theme = useAppTheme();
  const styles = createDateButtonStyles(theme);
  const safeDate = Number.isNaN(date.getTime()) ? startOfDay(new Date()) : date;
  const [showPicker, setShowPicker] = useState(false);
  const [tempDate, setTempDate] = useState(startOfDay(safeDate));

  const openPicker = () => {
    const initial = startOfDay(safeDate);

    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode: 'date',
        display: 'calendar',
        maximumDate: maximumDate ? startOfDay(maximumDate) : undefined,
        onChange: (event: DateTimePickerEvent, selectedDate?: Date) => {
          if (event.type !== 'set' || !selectedDate) {
            return;
          }
          onChange(startOfDay(selectedDate));
        },
      });
      return;
    }

    setTempDate(initial);
    setShowPicker(true);
  };

  return (
    <>
      <Pressable
        style={styles.button}
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel="Выбрать дату"
      >
        <Text style={styles.label} numberOfLines={1}>
          {format(safeDate, 'd MMMM yyyy', { locale: ru })}
        </Text>
      </Pressable>

      {Platform.OS === 'ios' ? (
        <Modal visible={showPicker} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Pressable onPress={() => setShowPicker(false)}>
                  <Text style={styles.modalAction}>Отмена</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    onChange(startOfDay(tempDate));
                    setShowPicker(false);
                  }}
                >
                  <Text style={[styles.modalAction, styles.modalConfirm]}>Готово</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={tempDate}
                mode="date"
                display="spinner"
                onChange={(_event, selectedDate) => {
                  if (selectedDate) {
                    setTempDate(startOfDay(selectedDate));
                  }
                }}
                maximumDate={maximumDate ? startOfDay(maximumDate) : undefined}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

function createDateButtonStyles(theme: ColorTokens) {
  return StyleSheet.create({
    button: {
      flexShrink: 1,
      justifyContent: 'center',
      paddingVertical: 2,
    },
    label: {
      fontFamily: typography.fontFamily.sans,
      fontSize: 18,
      fontWeight: '500',
      color: theme.text.primary,
      ...Platform.select({
        android: { includeFontPadding: false },
        default: {},
      }),
    },
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: theme.overlay.muted,
    },
    modalContent: {
      backgroundColor: theme.background.start,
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
      borderBottomColor: theme.overlay.border,
    },
    modalAction: {
      fontFamily: typography.fontFamily.sans,
      fontSize: 16,
      color: theme.text.secondary,
    },
    modalConfirm: {
      fontFamily: typography.fontFamily.sansBold,
      color: theme.text.accent,
    },
  });
}
