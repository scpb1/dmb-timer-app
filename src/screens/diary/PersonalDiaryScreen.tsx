import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

import { ScreenBackground } from '@/components/common/ScreenBackground';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { DiaryEditor } from '@/components/diary/DiaryEditor';
import { DiaryLockScreen } from '@/screens/diary/DiaryLockScreen';
import { useDiaryServiceMarks } from '@/hooks/useDiaryServiceMarks';
import { getDiaryLockPresence, type DiaryLockPresence } from '@/services/diaryLock';
import {
  touchDiarySession,
  unlockDiarySession,
  useDiarySessionUnlocked,
} from '@/services/diarySession';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import type { DiaryStackParamList } from '@/types/navigation';
import { diaryEntryCountLabel, resolveDiaryDateStamp } from '@/utils/diaryContent';

interface PersonalDiaryScreenProps {
  navigation: StackNavigationProp<DiaryStackParamList, 'PersonalDiary'>;
  route: RouteProp<DiaryStackParamList, 'PersonalDiary'>;
}

export function PersonalDiaryScreen({ navigation, route }: PersonalDiaryScreenProps) {
  const theme = useAppTheme();
  const date = resolveDiaryDateStamp(route.params?.date);
  const { enlistmentDate, demobilizationDate, dddCountMode } = useDiaryServiceMarks();
  const countLabel = diaryEntryCountLabel(date, demobilizationDate, enlistmentDate, dddCountMode);
  const [lockPresence, setLockPresence] = useState<DiaryLockPresence | null>(null);
  const sessionUnlocked = useDiarySessionUnlocked();

  useFocusEffect(
    useCallback(() => {
      void getDiaryLockPresence().then(setLockPresence);
    }, []),
  );

  if (!lockPresence) {
    return (
      <View style={styles.screen}>
        <ScreenBackground />
        <ScreenHeader title="Дневник" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator color={theme.text.primary} />
        </View>
      </View>
    );
  }

  if (lockPresence === 'unknown') {
    return (
      <View style={styles.screen}>
        <ScreenBackground />
        <ScreenHeader title="Дневник" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <Text style={[styles.error, { color: theme.text.primary }]}>Не удалось проверить защиту</Text>
          <Pressable onPress={() => void getDiaryLockPresence().then(setLockPresence)}>
            <Text style={[styles.retry, { color: theme.text.accent }]}>Повторить</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (lockPresence === 'enabled' && !sessionUnlocked) {
    return (
      <DiaryLockScreen
        onUnlock={() => unlockDiarySession()}
        onCancel={() => navigation.goBack()}
      />
    );
  }

  return (
    <View
      style={styles.editor}
      onStartShouldSetResponderCapture={() => {
        touchDiarySession();
        return false;
      }}
    >
      <DiaryEditor
        kind="personal"
        date={date}
        countLabel={countLabel}
        onDateChange={(nextDate) => navigation.setParams({ date: resolveDiaryDateStamp(nextDate) })}
      />
    </View>
  );
}

const styles = {
  screen: {
    flex: 1,
  },
  editor: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 12,
    paddingHorizontal: layout.screenPadding,
  },
  error: {
    fontFamily: typography.fontFamily.sans,
    fontSize: 16,
    textAlign: 'center' as const,
  },
  retry: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 15,
  },
} as const;
