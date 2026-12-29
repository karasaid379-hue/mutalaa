// The tafsir of an ayah (A24.6; Okuma deneyimi 6): the same screen in the Oku stack and in the library. Its text, the
// range of its sections and "Takip et" come with the content (A37); until then the screen holds the address of the route
// and says where the pack is.
import { ayahAddress, ayahFromNumbers, type SurahInfo } from '@mutalaa/reader-core';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDatabases } from '@/db/DbGate';
import { ChipSlot, useSurahs } from '@/features/reader';
import { formatSize, t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { Button, EmptyState } from '@/lib/ui';

import { tafsirPack } from './pack';
import { TafsirRange } from './TafsirRange';

const NO_SURAHS: ReadonlyMap<number, SurahInfo> = new Map();

function PackState() {
  const { device } = useDatabases();
  const [pack, setPack] = useState(() => tafsirPack(device));
  // It may have been downloaded or deleted while another screen was in front.
  useFocusEffect(useCallback(() => setPack(tafsirPack(device)), [device]));

  if (pack.state === 'indirilmedi') {
    return (
      <EmptyState testID="tefsir-indirilmedi" title={t('tefsir.indirilmedi')}>
        {/* The download itself is that of the storage manager (A29). */}
        <Button
          testID="tefsir-indir"
          label={t('tefsir.indir', { boyut: formatSize(pack.sizeBytes) })}
          onPress={() => router.navigate('/ayarlar/depolama')}
        />
      </EmptyState>
    );
  }
  // Not in this build, or installed while its text cannot be shown yet.
  return <EmptyState testID="tefsir-hazirlaniyor" title={t('tefsir.hazirlaniyor')} />;
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/oku'));

export function TafsirReaderScreen() {
  const tokens = useThemeTokens();
  const params = useLocalSearchParams<{ sure: string; ayet: string }>();
  const anchor = ayahFromNumbers(params.sure, params.ayet);
  const address = anchor === null ? null : ayahAddress(anchor);
  const surahs = useSurahs().data ?? NO_SURAHS;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.yuzey }}>
      <ScrollView>
        <View testID="ekran-tefsir" className="gap-3 p-4">
          <View className="items-end">
            <Button
              testID="tefsir-kapat"
              variant="ghost"
              label={t('genel.kapat')}
              onPress={leave}
            />
          </View>
          {address === null ? (
            <EmptyState testID="adres-bulunamadi" title={t('adres.bulunamadi')}>
              <Button
                testID="adres-okumaya-don"
                label={t('genel.okumayaDon')}
                onPress={() => router.dismissTo('/oku')}
              />
            </EmptyState>
          ) : (
            <TafsirRange
              sure={address.sure}
              first={address.ayet}
              last={address.ayet}
              active={address.ayet}
              surahs={surahs}
            >
              <PackState />
            </TafsirRange>
          )}
        </View>
      </ScrollView>
      <ChipSlot />
    </SafeAreaView>
  );
}
