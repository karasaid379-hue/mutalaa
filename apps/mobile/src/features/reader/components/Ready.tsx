// The states of a content of the reader before it can be drawn (A24.3). Without Amiri Quran no Quran text is drawn:
// the system font would be taken silently (K-57 item 10).
import { isLoaded } from 'expo-font';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { AppError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { captureError } from '@/lib/telemetry';
import { Button, EmptyState, Skeleton } from '@/lib/ui';

import { QURAN_FONT } from '../mushaf-c/QuranText';

type Loadable =
  | { readonly state: 'yukleniyor' }
  | { readonly state: 'hata'; readonly retry: () => void }
  | { readonly state: 'hazir' };

interface ReadyProps<C extends Loadable> {
  content: C;
  /** The content holds Quran text. */
  quran?: boolean;
  children: (content: Extract<C, { state: 'hazir' }>) => ReactNode;
}

export function Ready<C extends Loadable>({ content, quran = false, children }: ReadyProps<C>) {
  // "Try again" has to draw this component again to ask for the font once more.
  const [, setAttempt] = useState(0);
  const missing = quran && !isLoaded(QURAN_FONT);

  useEffect(() => {
    if (!missing) return;
    captureError(new AppError('unknown', { cause: 'font' }), { errorKind: 'kuran_yazi_tipi' });
  }, [missing]);

  const state: Loadable = content;
  if (missing || state.state === 'hata') {
    return (
      <EmptyState
        testID="sayfa-hata"
        title={t('hata.baslik')}
        description={t('okuyucu.sayfaGosterilemedi')}
      >
        <Button
          testID="sayfa-yeniden-dene"
          label={t('hata.yenidenDene')}
          onPress={() => {
            setAttempt((attempt) => attempt + 1);
            if (state.state === 'hata') state.retry();
          }}
        />
      </EmptyState>
    );
  }

  if (state.state === 'yukleniyor') {
    return (
      <View
        testID="sayfa-yukleniyor"
        accessible
        accessibilityLabel={t('genel.hazirlaniyor')}
        className="gap-4 p-4"
      >
        <Skeleton height={32} />
        <Skeleton height={32} />
        <Skeleton height={32} />
      </View>
    );
  }

  return children(content as Extract<C, { state: 'hazir' }>);
}
