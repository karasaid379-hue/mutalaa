// The screen behind a deep link (K-58 item 10): it reads the address, hands it to the reader and goes there. The
// reader makes the jump once it knows where it is, so no timer is needed.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useDatabases } from '@/db/DbGate';
import { linkScheme } from '@/lib/env';
import { t } from '@/lib/i18n';
import { captureError } from '@/lib/telemetry';
import { Skeleton } from '@/lib/ui';

import { useReader } from '../hooks/useReader';
import { INVALID_LINK, readLink, type LinkOutcome } from './read-link';

/** Only the last link that came is opened, also while an earlier one is still being looked up. */
let latest = 0;

export function DeepLinkScreen() {
  const { capa, panel, aralik } = useLocalSearchParams<{
    capa: string[];
    panel?: string;
    aralik?: string;
  }>();
  const { sql } = useDatabases().content;
  const path = [capa].flat().join('/');

  useEffect(() => {
    // Set when the screen is left: what it reads is then dropped.
    let left = false;
    const mine = ++latest;
    const query = aralik === undefined ? '' : `?aralik=${aralik}`;
    void readLink(sql, `${linkScheme}://${path}${query}`, panel)
      .catch((error: unknown): LinkOutcome => {
        captureError(error, { errorKind: 'derin_baglanti' });
        return INVALID_LINK;
      })
      .then((outcome) => {
        if (left || mine !== latest) return;
        useReader.setState(
          'jump' in outcome
            ? { jump: outcome.jump, warning: null }
            : { warning: outcome.warning, jump: null },
        );
        router.dismissTo('/oku');
      });
    return () => {
      left = true;
    };
  }, [aralik, panel, path, sql]);

  return (
    <View
      testID="ekran-baglanti"
      accessible
      accessibilityLabel={t('derinBaglanti.aciliyor')}
      className="gap-4 p-4"
    >
      <Skeleton height={32} />
    </View>
  );
}
