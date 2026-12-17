import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { CONFIG_KEYS } from '@/types/config';
import { getConfigs } from '@/services/database';
import { parseStoredDate } from '@/utils/storedDate';
import { buildServicePicture, type ServicePicture } from '@/utils/serviceRituals';

/** Даты службы и снимок ритуалов. Обновляется реже секунды: лента и так почти не двигается. */
export function useServicePicture(): { isLoading: boolean; picture: ServicePicture | null } {
  const [dates, setDates] = useState<{ start: Date | null; end: Date | null } | null>(null);
  const [now, setNow] = useState(() => new Date());

  const reload = useCallback(async () => {
    const raw = await getConfigs([CONFIG_KEYS.ENLISTMENT_DATE, CONFIG_KEYS.DEMOBILIZATION_DATE]);
    setDates({
      start: parseStoredDate(raw[CONFIG_KEYS.ENLISTMENT_DATE]),
      end: parseStoredDate(raw[CONFIG_KEYS.DEMOBILIZATION_DATE]),
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const picture =
    dates?.start && dates.end ? buildServicePicture(dates.start, dates.end, now) : null;

  return { isLoading: dates == null, picture };
}
