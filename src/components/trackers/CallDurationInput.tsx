import { StyleSheet, Text, TextInput, View } from 'react-native';

import { parseDurationPart } from '@/utils/durationFormat';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface CallDurationInputProps {
  hours: number;
  minutes: number;
  seconds: number;
  onChangeHours: (value: number) => void;
  onChangeMinutes: (value: number) => void;
  onChangeSeconds: (value: number) => void;
}

export function CallDurationInput({
  hours,
  minutes,
  seconds,
  onChangeHours,
  onChangeMinutes,
  onChangeSeconds,
}: CallDurationInputProps) {
  const theme = useAppTheme();

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: theme.text.secondary }]}>Длительность</Text>
      <View style={styles.row}>
        <View style={styles.field}>
          <TextInput
            style={[
              styles.input,
              {
                borderColor: theme.input.border,
                color: theme.text.primary,
                backgroundColor: theme.overlay.fill,
              },
            ]}
            value={String(hours)}
            onChangeText={(text) => onChangeHours(parseDurationPart(text, 16))}
            keyboardType="number-pad"
            maxLength={2}
          />
          <Text style={[styles.unit, { color: theme.text.secondary }]}>ч</Text>
        </View>
        <View style={styles.field}>
          <TextInput
            style={[
              styles.input,
              {
                borderColor: theme.input.border,
                color: theme.text.primary,
                backgroundColor: theme.overlay.fill,
              },
            ]}
            value={String(minutes)}
            onChangeText={(text) => onChangeMinutes(parseDurationPart(text, 59))}
            keyboardType="number-pad"
            maxLength={2}
          />
          <Text style={[styles.unit, { color: theme.text.secondary }]}>мин</Text>
        </View>
        <View style={styles.field}>
          <TextInput
            style={[
              styles.input,
              {
                borderColor: theme.input.border,
                color: theme.text.primary,
                backgroundColor: theme.overlay.fill,
              },
            ]}
            value={String(seconds)}
            onChangeText={(text) => onChangeSeconds(parseDurationPart(text, 59))}
            keyboardType="number-pad"
            maxLength={2}
          />
          <Text style={[styles.unit, { color: theme.text.secondary }]}>сек</Text>
        </View>
      </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    width: 56,
    height: 44,
    borderWidth: 1,
    borderRadius: 4,
    textAlign: 'center',
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 18,
  },
  unit: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
  },
});
