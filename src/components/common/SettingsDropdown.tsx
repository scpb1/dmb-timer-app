import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

export interface DropdownOption<T extends string | number> {
  value: T;
  label: string;
  swatch?: string;
  /** Значок отдельно от подписи, чтобы жирный шрифт выбранной кнопки его не наклонял. */
  mark?: string;
}

interface SettingsDropdownProps<T extends string | number> {
  label: string;
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
}

export function SettingsDropdown<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SettingsDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const theme = useAppTheme();
  const selected = options.find((option) => option.value === value);

  const handleSelect = (next: T) => {
    onChange(next);
    setIsOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={[styles.label, { color: theme.text.secondary }]}>{label}</Text> : null}
      <Pressable
        style={[
          styles.trigger,
          {
            backgroundColor: theme.overlay.fill,
            borderColor: theme.overlay.border,
          },
          isOpen && { borderColor: theme.text.accent },
        ]}
        onPress={() => setIsOpen((prev) => !prev)}
      >
        <View style={styles.triggerMain}>
          {selected?.swatch ? (
            <View style={[styles.swatch, { backgroundColor: selected.swatch }]} />
          ) : null}
          <Text style={[styles.triggerText, { color: theme.text.primary }]}>
            {selected?.label ?? '—'}
          </Text>
        </View>
        <Feather
          name={isOpen ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={theme.text.secondary}
        />
      </Pressable>

      {isOpen ? (
        <ScrollView
          style={[
            styles.menu,
            { borderColor: theme.overlay.border, backgroundColor: theme.overlay.fill },
          ]}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <Pressable
                key={String(option.value)}
                style={[styles.menuItem, isSelected && styles.menuItemSelected]}
                onPress={() => handleSelect(option.value)}
              >
                <View style={styles.triggerMain}>
                  {option.swatch ? (
                    <View style={[styles.swatch, { backgroundColor: option.swatch }]} />
                  ) : null}
                  <Text
                    style={[
                      styles.menuItemText,
                      { color: theme.text.primary },
                      isSelected && { color: theme.text.accent },
                    ]}
                  >
                    {option.label}
                  </Text>
                </View>
                {isSelected ? (
                  <Feather name="check" size={18} color={theme.text.accent} />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 20,
  },
  label: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    marginBottom: 8,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 4,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  triggerMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  triggerText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 17,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  menu: {
    marginTop: 4,
    maxHeight: 320,
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(167, 154, 138, 0.25)',
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(167, 154, 138, 0.15)',
  },
  menuItemSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  menuItemText: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
  },
});
