import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { LETTER_OBJECT } from '@/components/diary/envelopeArt';
import { useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';

interface SealLetterConfirmModalProps {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Подтверждение перед запечатыванием: после этого письмо не правится до дембеля. */
export function SealLetterConfirmModal({ visible, onCancel, onConfirm }: SealLetterConfirmModalProps) {
  const theme = useAppTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Отмена"
        />
        <View style={styles.card}>
          <Text style={[styles.title, { color: theme.text.primary }]}>Запечатать письмо?</Text>
          <Text style={[styles.body, { color: theme.text.primary }]}>
            После этого его нельзя будет изменить до дембеля.
          </Text>
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              style={styles.action}
              accessibilityRole="button"
              accessibilityLabel="Отмена"
            >
              <Text style={[styles.actionLabel, { color: theme.text.primary }]}>Отмена</Text>
            </Pressable>
            <View style={styles.actionSplit} />
            <Pressable
              onPress={onConfirm}
              style={styles.action}
              accessibilityRole="button"
              accessibilityLabel="Запечатать"
            >
              <Text style={[styles.actionLabel, styles.actionStrong, { color: theme.text.primary }]}>
                Запечатать
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(51, 51, 51, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: LETTER_OBJECT.sheet,
    borderWidth: LETTER_OBJECT.strokeWidth,
    borderColor: LETTER_OBJECT.stroke,
    paddingTop: 22,
    elevation: 0,
    shadowOpacity: 0,
  },
  title: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 17,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  body: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 20,
  },
  actions: {
    flexDirection: 'row',
    borderTopWidth: LETTER_OBJECT.strokeWidth,
    borderTopColor: LETTER_OBJECT.stroke,
  },
  action: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSplit: {
    width: LETTER_OBJECT.strokeWidth,
    backgroundColor: LETTER_OBJECT.stroke,
  },
  actionLabel: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 15,
  },
  actionStrong: {
    fontFamily: typography.fontFamily.sansBold,
  },
});
