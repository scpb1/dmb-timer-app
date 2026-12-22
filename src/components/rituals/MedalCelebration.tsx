import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfettiBurst } from '@/components/rituals/ConfettiBurst';
import { RitualIcon } from '@/components/rituals/RitualBits';
import { FEATURES } from '@/constants';
import { CONFIG_KEYS } from '@/types/config';
import { getConfigs, setConfig } from '@/services/database';
import { layout, useAppTheme } from '@/theme';
import { typography } from '@/theme/typography';
import { logger } from '@/utils/logger';
import { parseStoredDate } from '@/utils/storedDate';
import { buildServicePicture, nextMedalSighting } from '@/utils/serviceRituals';

/** Ловит новую медаль на любом экране, пока открыта главная вкладка. Первый запуск молчит. */
export function MedalCelebration({ onOpenMedals }: { onOpenMedals: () => void }) {
  const theme = useAppTheme();
  const busy = useRef(false);
  const [burstId, setBurstId] = useState(0);
  const [burstVisible, setBurstVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const check = useCallback(async () => {
    if (!FEATURES.showMedalsTab || busy.current) {
      return;
    }
    busy.current = true;
    try {
      const raw = await getConfigs([
        CONFIG_KEYS.ENLISTMENT_DATE,
        CONFIG_KEYS.DEMOBILIZATION_DATE,
        CONFIG_KEYS.MEDALS_SEEN_COUNT,
      ]);
      const start = parseStoredDate(raw[CONFIG_KEYS.ENLISTMENT_DATE]);
      const end = parseStoredDate(raw[CONFIG_KEYS.DEMOBILIZATION_DATE]);
      if (!start || !end) {
        return;
      }
      const picture = buildServicePicture(start, end, new Date());
      const sighting = nextMedalSighting(raw[CONFIG_KEYS.MEDALS_SEEN_COUNT], picture.medals);
      if (sighting.persist) {
        await setConfig(CONFIG_KEYS.MEDALS_SEEN_COUNT, String(sighting.seen));
      }
      if (sighting.freshTitles.length === 0) {
        return;
      }
      const latest = sighting.freshTitles[sighting.freshTitles.length - 1] ?? 'Новая медаль';
      const extra = sighting.freshTitles.length - 1;
      setToast(extra > 0 ? `${latest} и ещё ${extra}` : latest);
      setBurstVisible(true);
      setBurstId((value) => value + 1);
    } catch (error) {
      logger.error('Не удалось сверить медали', error);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void check();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void check();
      }
    });
    const id = setInterval(() => {
      void check();
    }, 60_000);
    return () => {
      subscription.remove();
      clearInterval(id);
    };
  }, [check]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <View pointerEvents="box-none" style={styles.host}>
      {burstVisible ? (
        <ConfettiBurst burstId={burstId} onDone={() => setBurstVisible(false)} />
      ) : null}
      {toast ? (
        <Pressable
          style={[
            styles.toast,
            { backgroundColor: theme.overlay.fill, borderColor: theme.overlay.border },
          ]}
          onPress={() => {
            setToast(null);
            onOpenMedals();
          }}
          accessibilityRole="button"
          accessibilityLabel="Новая медаль"
        >
          <RitualIcon name="medal-outline" color={theme.text.accent} size={26} />
          <View style={styles.toastText}>
            <Text style={[styles.kicker, { color: theme.text.accent }]}>Новая медаль</Text>
            <Text style={[styles.title, { color: theme.text.primary }]}>{toast}</Text>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
  },
  toast: {
    position: 'absolute',
    left: layout.screenPadding,
    right: layout.screenPadding,
    bottom: 108,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: layout.cardBorderRadius,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  toastText: {
    flex: 1,
  },
  kicker: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  title: {
    fontFamily: typography.fontFamily.sansBold,
    fontSize: 16,
    marginTop: 2,
  },
});
