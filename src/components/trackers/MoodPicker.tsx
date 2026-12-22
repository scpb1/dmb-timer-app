import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MoodIcon } from '@/components/trackers/MoodIcon';
import { TRACKER_MOOD_LIMIT, TRACKER_MOODS, type TrackerMood } from '@/types/trackers';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface MoodPickerProps {
  value: TrackerMood[];
  onChange: (moods: TrackerMood[]) => void;
}

export function MoodPicker({ value, onChange }: MoodPickerProps) {
  const theme = useAppTheme();
  const toggleMood = (moodId: TrackerMood) => {
    if (value.includes(moodId)) {
      onChange(value.filter((item) => item !== moodId));
      return;
    }
    if (value.length >= TRACKER_MOOD_LIMIT) {
      return;
    }
    onChange([...value, moodId]);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: theme.text.secondary }]}>Настроение · до {TRACKER_MOOD_LIMIT}</Text>
      <View style={styles.grid}>
        {TRACKER_MOODS.map((mood) => {
          const isSelected = value.includes(mood.id);

          return (
            <Pressable
              key={mood.id}
              style={[
                styles.chip,
                {
                  borderColor: isSelected ? mood.color : theme.overlay.border,
                  backgroundColor: isSelected ? mood.bgColor : theme.overlay.fill,
                },
                isSelected && styles.chipSelected,
              ]}
              onPress={() => toggleMood(mood.id)}
              accessibilityRole="button"
              accessibilityLabel={mood.label}
              accessibilityState={{ selected: isSelected }}
            >
              <MoodIcon moodId={mood.id} size={15} />
              <Text
                style={[
                  styles.chipText,
                  { color: theme.text.primary },
                  isSelected && { color: mood.color, fontFamily: typography.fontFamily.sansBold },
                ]}
              >
                {mood.label}
              </Text>
            </Pressable>
          );
        })}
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 4,
    borderWidth: 1,
  },
  chipSelected: {
    borderWidth: 1.5,
  },
  chipText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 13,
  },
});
