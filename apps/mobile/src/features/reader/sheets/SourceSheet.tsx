// "Kaynak" (A24.5; K-42): the credit of the Quran text with its link and its notice as `core` carries them, and the
// licence texts of its fonts. Nothing of it is written or shortened here. The full list of sources comes with A32.
import { loadSourceCredit } from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Linking, View } from 'react-native';

import { useDatabases } from '@/db/DbGate';
import { AppError } from '@/lib/errors';
import { AMIRI_QURAN_NOTICE, MUSHAF_A_NOTICE } from '@/lib/font-notice';
import { t } from '@/lib/i18n';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';
import { Button, Skeleton, ThemedText } from '@/lib/ui';

/** Source id of the Quran text in table `attribution` (pipeline/sources). */
const QURAN_SOURCE = 'tanzil-uthmani';

/** A phone without a browser is no reason to fail. */
const open = (url: string) => void Linking.openURL(url).catch(() => {});

function QuranCredit() {
  const { sql, coreVersion } = useDatabases().content;
  const credit = useQuery({
    ...contentQuery,
    queryKey: qk.credit(QURAN_SOURCE, coreVersion),
    queryFn: () => loadSourceCredit(sql, QURAN_SOURCE),
    retry: false,
  });
  const missing = credit.isError || credit.data === null;

  useEffect(() => {
    if (!missing) return;
    captureError(new AppError('unknown', { cause: 'attribution' }), {
      errorKind: 'atif',
      packId: 'core',
      packVersion: coreVersion,
    });
  }, [coreVersion, missing]);

  if (missing) {
    return (
      <ThemedText testID="kaynak-bulunamadi" accessibilityRole="alert">
        {t('kaynak.bulunamadi')}
      </ThemedText>
    );
  }
  if (!credit.data) return <Skeleton height={32} />;
  const { title, required_credit, source_url, notice_text } = credit.data;
  return (
    <View className="gap-2">
      <ThemedText>{title}</ThemedText>
      <ThemedText testID="kaynak-atif">{required_credit}</ThemedText>
      {source_url ? (
        <>
          <ThemedText rol="aciklama" ton="metinIkincil" testID="kaynak-adres">
            {source_url}
          </ThemedText>
          <Button
            testID="kaynak-baglanti"
            variant="link"
            label={t('kaynak.baglanti')}
            onPress={() => open(source_url)}
          />
        </>
      ) : null}
      {notice_text ? (
        <ThemedText testID="kaynak-bildirim" rol="dipnot" selectable>
          {notice_text}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function SourceSheet() {
  return (
    <>
      <View className="gap-2">
        <ThemedText rol="alt-baslik" accessibilityRole="header">
          {t('kaynak.kuranMetni')}
        </ThemedText>
        <QuranCredit />
      </View>
      <View className="gap-2">
        <ThemedText rol="alt-baslik" accessibilityRole="header">
          {t('kaynak.yaziTipi')}
        </ThemedText>
        <ThemedText testID="kaynak-yazi-tipi" rol="dipnot" selectable>
          {AMIRI_QURAN_NOTICE}
        </ThemedText>
      </View>
      <View className="gap-2">
        <ThemedText rol="alt-baslik" accessibilityRole="header">
          {t('kaynak.yaziTipiMedine')}
        </ThemedText>
        <ThemedText testID="kaynak-yazi-tipi-medine" rol="dipnot" selectable>
          {MUSHAF_A_NOTICE}
        </ThemedText>
      </View>
    </>
  );
}
