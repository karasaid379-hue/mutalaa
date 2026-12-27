// The index of the reader (A24.6; Mobil ekranlar 3.2): a typed ayah or page, the surahs and the juz. Choosing asks the
// reader for the place (useReader.jump) and goes back to it. A page is offered only while `core` has a page map; a
// surah is called by its number while `core` has no names.
import { ayahCount, SURAH_TOTAL } from '@mutalaa/anchors';
import {
  ayahAddress,
  ayahByIndex,
  ayahFromInput,
  PAGE_COUNT,
  pageFromInput,
  pageRange,
  type QuranMarker,
  type SurahInfo,
} from '@mutalaa/reader-core';
import { spacing, touchTarget } from '@mutalaa/ui-tokens/tokens';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  Keyboard,
  Pressable,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFocusMode } from '@/lib/focus-mode';
import { t } from '@/lib/i18n';
import { useThemeTokens } from '@/lib/theme';
import { Button, ThemedText } from '@/lib/ui';
import { Tabs, TabsList, TabsTrigger } from '@/lib/ui/reusables/tabs';
import { Text } from '@/lib/ui/reusables/text';

import { rangeName, surahTitle, type Surahs } from '../components/page-label';
import { useJuzStarts, usePageMap, useSurahs } from '../hooks/useQuranIndex';
import { useReader } from '../hooks/useReader';
import { AddressField } from './AddressField';

type Part = 'sure' | 'cuz';

const SURAHS = Array.from({ length: SURAH_TOTAL }, (_, i) => i + 1);
const NONE: readonly number[] = [];
const NO_SURAHS: ReadonlyMap<number, SurahInfo> = new Map();
const NO_JUZ: readonly QuranMarker[] = [];

const row: ViewStyle = { minHeight: touchTarget };
const cell: ViewStyle = { minWidth: spacing['16'], minHeight: touchTarget };

function SurahRow({
  sure,
  surahs,
  onPress,
}: {
  sure: number;
  surahs: Surahs;
  onPress: (anchor: string) => void;
}) {
  const title = surahTitle(sure, surahs);
  const count = ayahCount(sure);
  // A surah without a name is called by its number already; it is not said twice.
  const named = Boolean(surahs.get(sure)?.name);
  const anchor = `q:${sure}:1`;
  return (
    <Pressable
      testID={`fihrist-sure-${anchor}`}
      accessibilityRole="button"
      accessibilityLabel={
        named
          ? t('fihrist.sureSatiri', { ad: title, no: sure, sayi: count })
          : t('fihrist.sureSatiriSayisal', { ad: title, sayi: count })
      }
      className="flex-row items-center gap-3 border-b border-border px-4 py-2 active:bg-accent"
      style={row}
      onPress={() => onPress(anchor)}
    >
      {named ? (
        <ThemedText rol="aciklama" ton="metinIkincil">
          {sure}
        </ThemedText>
      ) : null}
      <ThemedText className="flex-1">{title}</ThemedText>
      <ThemedText rol="dipnot" ton="metinIkincil">
        {t('okuyucu.ayetSayisi', { sayi: count })}
      </ThemedText>
    </Pressable>
  );
}

function JuzGrid({
  juz,
  surahs,
  onPress,
}: {
  juz: readonly QuranMarker[];
  surahs: Surahs;
  onPress: (anchor: string) => void;
}) {
  return (
    <View testID="fihrist-cuzler" className="flex-row flex-wrap gap-2 px-4 py-3">
      {juz.map(({ no, anchor }) => {
        const start = ayahAddress(anchor);
        return (
          <Pressable
            key={no}
            testID={`fihrist-cuz-${anchor}`}
            accessibilityRole="button"
            accessibilityLabel={t('fihrist.cuzEtiketi', {
              no,
              aralik: rangeName(start, start, surahs),
            })}
            className="items-center justify-center rounded-md border border-input px-2 active:bg-accent"
            style={cell}
            onPress={() => onPress(anchor)}
          >
            <ThemedText>{no}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Goes back to the reader, under the index or in its place. */
const toReader = () => router.dismissTo('/oku');

export function FihristScreen() {
  const tokens = useThemeTokens();
  const surahs = useSurahs().data ?? NO_SURAHS;
  const map = usePageMap().data;
  const juz = useJuzStarts().data ?? NO_JUZ;
  const pages = map?.state === 'hazir' ? map.pages : undefined;
  const [part, setPart] = useState<Part>('sure');
  const [notFound, setNotFound] = useState(false);
  // Without its starts there is no juz to choose.
  const shown: Part = juz.length > 0 ? part : 'sure';

  // However the index is left, the keyboard goes with it.
  useFocusEffect(useCallback(() => () => Keyboard.dismiss(), []));

  /** null: what was typed is no address. */
  const go = useCallback((anchor: string | null) => {
    if (anchor === null) {
      setNotFound(true);
      AccessibilityInfo.announceForAccessibility(t('adres.bulunamadi'));
      return;
    }
    Keyboard.dismiss();
    useFocusMode.setState({ hidden: false });
    useReader.setState({ jump: { anchor } });
    toReader();
  }, []);

  const goToPage = (text: string) => {
    const page = pageFromInput(text);
    const range = page === null || pages === undefined ? null : pageRange(pages, page);
    go(range === null ? null : ayahByIndex(range.first).anchor);
  };
  const edit = () => setNotFound(false);

  const header = (
    <View className="gap-3 pb-2">
      <View className="flex-row items-center gap-2 px-4 pt-2">
        <ThemedText rol="baslik" accessibilityRole="header" className="flex-1">
          {t('okuyucu.fihrist')}
        </ThemedText>
        <Button
          testID="fihrist-kapat"
          variant="ghost"
          label={t('genel.kapat')}
          onPress={toReader}
        />
      </View>
      <View className="gap-3 px-4">
        <AddressField
          testID="fihrist-ayet"
          label={t('fihrist.ayetAdresi')}
          placeholder={t('fihrist.ayetOrnegi')}
          action={t('fihrist.ayeteGit')}
          // Android has no keyboard with digits and a colon; it shows its usual one.
          keyboardType="numbers-and-punctuation"
          onEdit={edit}
          onSubmit={(text) => go(ayahFromInput(text))}
        />
        {pages === undefined ? null : (
          <AddressField
            testID="fihrist-sayfa"
            label={t('fihrist.sayfaNumarasi')}
            placeholder={t('fihrist.sayfaOrnegi', { son: PAGE_COUNT })}
            action={t('fihrist.sayfayaGit')}
            keyboardType="number-pad"
            onEdit={edit}
            onSubmit={goToPage}
          />
        )}
        {notFound ? (
          <ThemedText testID="fihrist-hata" ton="isaret" accessibilityRole="alert">
            {t('adres.bulunamadi')}
          </ThemedText>
        ) : null}
        {juz.length > 0 ? (
          <Tabs value={part} onValueChange={(next) => setPart(next as Part)}>
            <TabsList>
              <TabsTrigger
                testID="fihrist-sekme-sure"
                value="sure"
                accessibilityLabel={t('fihrist.sureler')}
              >
                <Text>{t('fihrist.sureler')}</Text>
              </TabsTrigger>
              <TabsTrigger
                testID="fihrist-sekme-cuz"
                value="cuz"
                accessibilityLabel={t('fihrist.cuzler')}
              >
                <Text>{t('fihrist.cuzler')}</Text>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        ) : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.yuzey }}>
      <View testID="ekran-fihrist" style={{ flex: 1 }}>
        {/* One list: with large letters the fields scroll away and leave the room to the surahs. */}
        <FlatList
          testID="fihrist-listesi"
          data={shown === 'sure' ? SURAHS : NONE}
          keyExtractor={String}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListHeaderComponent={header}
          ListFooterComponent={
            shown === 'cuz' ? <JuzGrid juz={juz} surahs={surahs} onPress={go} /> : undefined
          }
          renderItem={({ item }) => <SurahRow sure={item} surahs={surahs} onPress={go} />}
        />
      </View>
    </SafeAreaView>
  );
}
