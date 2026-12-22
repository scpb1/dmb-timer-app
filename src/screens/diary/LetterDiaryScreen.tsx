import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { format } from 'date-fns';
import { Feather } from '@expo/vector-icons';

import { DiaryEditor } from '@/components/diary/DiaryEditor';
import { useDiaryEntry, useLetterThemeTitle } from '@/hooks/useDiary';
import { useServicePicture } from '@/hooks/useServicePicture';
import { letterOpenState } from '@/utils/diaryMeta';
import { useAppTheme } from '@/theme';
import type { DiaryStackParamList } from '@/types/navigation';

interface LetterDiaryScreenProps {
  navigation: StackNavigationProp<DiaryStackParamList, 'LetterEditor'>;
  route: RouteProp<DiaryStackParamList, 'LetterEditor'>;
}

function todayStamp(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function LetterDiaryScreen({ navigation, route }: LetterDiaryScreenProps) {
  const theme = useAppTheme();
  const letterId = route.params.letterId;
  const themeId = route.params.themeId;
  const startFresh = route.params.startFresh;
  const { picture } = useServicePicture();
  const afterDemobilization = picture?.phase === 'after';
  const { entry, isLoading } = useDiaryEntry('letter', todayStamp(), letterId);
  const date = entry?.entryDate ?? todayStamp();
  const themeTitle = useLetterThemeTitle(themeId, date);
  const openState = letterOpenState(entry?.sealed ?? false, Boolean(afterDemobilization));
  const readOnly = openState === 'readable';
  const lockedOnOpenRef = useRef(false);
  const [denyAccess, setDenyAccess] = useState(false);

  useEffect(() => {
    if (!themeId) {
      navigation.replace('LetterTheme', { letterId });
    }
  }, [letterId, navigation, themeId]);

  useEffect(() => {
    if (startFresh || isLoading || lockedOnOpenRef.current) {
      return;
    }
    lockedOnOpenRef.current = true;
    if (entry?.sealed && openState === 'locked') {
      setDenyAccess(true);
      Alert.alert('До дембеля', 'Письмо откроется после дембеля.');
      navigation.goBack();
    }
  }, [entry?.sealed, isLoading, navigation, openState, startFresh]);

  const changeTheme = () => {
    Alert.alert(
      'Точно поменять?',
      'Новая тема откроет чистый лист. Старое письмо останется, пока вы не сохраните новый текст.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Поменять',
          style: 'destructive',
          onPress: () => navigation.replace('LetterTheme', { letterId }),
        },
      ],
    );
  };

  const lockedOnOpen =
    !startFresh && Boolean(entry?.sealed && openState === 'locked' && !lockedOnOpenRef.current);
  if (!themeId || (!startFresh && isLoading) || denyAccess || lockedOnOpen) {
    return null;
  }

  return (
    <DiaryEditor
      kind="letter"
      date={date}
      entryId={letterId}
      themeId={themeId}
      themeTitle={themeTitle}
      startFresh={startFresh}
      hideDate
      readOnly={readOnly}
      extraHeaderAction={
        readOnly ? undefined : (
          <Pressable
            onPress={changeTheme}
            style={styles.shuffle}
            accessibilityRole="button"
            accessibilityLabel="Поменять тему"
          >
            <Feather name="shuffle" size={20} color={theme.text.primary} />
          </Pressable>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  shuffle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
