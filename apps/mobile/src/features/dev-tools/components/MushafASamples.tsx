// The sample pages of A26 to be looked at (İ-37), and any other page by its number.
import { PAGE_COUNT, PAGE_ROWS, pageFromInput, type PageSize } from '@mutalaa/reader-core';
import { useState } from 'react';
import { Keyboard, TextInput, View } from 'react-native';

import { useThemeTokens } from '@/lib/theme';
import { Button, textStyle, ThemedText } from '@/lib/ui';

import { texts } from '../texts';
import { MushafATrial } from './MushafATrial';
import { Steps } from './Steps';

const t = texts.mushafA;

export const SAMPLE_PAGES = [
  1, 2, 27, 42, 45, 76, 77, 145, 177, 187, 223, 254, 443, 451, 565, 577, 597, 604,
] as const;

export function MushafASamples({ size, fontFamily }: { size: PageSize; fontFamily: string }) {
  const tokens = useThemeTokens();
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('');
  const [invalid, setInvalid] = useState(false);
  /** Of the page it names: the time of another page is not shown under this one. */
  const [time, setTime] = useState<{ page: number; ms: number } | null>(null);
  const [failed, setFailed] = useState<number | null>(null);

  const show = (next: number) => {
    setInvalid(false);
    setFailed(null);
    setPage(next);
  };
  const openTyped = () => {
    const next = pageFromInput(typed);
    if (next === null) {
      setInvalid(true);
      return;
    }
    Keyboard.dismiss();
    show(next);
  };

  /** Above and below the page, which is higher than the screen. */
  const turns = (place: '' | '-alt') => (
    <View className="flex-row flex-wrap gap-2">
      <Button
        testID={`mushaf-a-onceki${place}`}
        label={t.onceki}
        disabled={page <= 1}
        onPress={() => show(page - 1)}
      />
      <Button
        testID={`mushaf-a-sonraki${place}`}
        label={t.sonraki}
        disabled={page >= PAGE_COUNT}
        onPress={() => show(page + 1)}
      />
    </View>
  );

  return (
    <View className="gap-3">
      <View className="gap-3 px-4">
        <ThemedText>{t.sayfaAmac.replace('{sayi}', String(SAMPLE_PAGES.length))}</ThemedText>
        <Steps steps={t.sayfaAdimlar} />
        <View className="flex-row flex-wrap gap-2">
          {SAMPLE_PAGES.map((no) => (
            <Button
              key={no}
              testID={`mushaf-a-ornek-${no}`}
              label={`${no === page ? t.secili : ''}${no}`}
              spoken={t.sayfa.replace('{no}', String(no))}
              selected={no === page}
              variant={no === page ? 'secondary' : 'outline'}
              onPress={() => show(no)}
            />
          ))}
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          <TextInput
            testID="mushaf-a-sayfa-no"
            accessibilityLabel={t.sayfaNo}
            placeholder={t.sayfaNo}
            placeholderTextColor={tokens.metinIkincil}
            keyboardType="number-pad"
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={openTyped}
            className="min-h-[48px] min-w-[200px] flex-1 rounded-md border border-input px-3"
            style={[textStyle('govde'), { lineHeight: undefined, color: tokens.metin }]}
          />
          <Button testID="mushaf-a-sayfa-ac" label={t.sayfayiAc} onPress={openTyped} />
        </View>
        {invalid ? <ThemedText accessibilityRole="alert">{t.sayfaGecersiz}</ThemedText> : null}
        {turns('')}
        <ThemedText testID="mushaf-a-sayfa-suresi" rol="aciklama">
          {[
            t.sayfa.replace('{no}', String(page)),
            time?.page === page ? t.cizimSuresi.replace('{sure}', String(Math.round(time.ms))) : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
        {failed === page ? <ThemedText accessibilityRole="alert">{t.veriHata}</ThemedText> : null}
      </View>
      {/* The room of the page stays while the next one is read, so that the scroll position does. */}
      <View style={{ minHeight: size.rowHeight * PAGE_ROWS }}>
        <MushafATrial
          key={`${page}-${size.column}-${size.rowHeight}`}
          page={page}
          size={size}
          fontFamily={fontFamily}
          onDone={(result) => setTime({ page, ms: result.page })}
          onFail={() => setFailed(page)}
        />
      </View>
      <View className="px-4">{turns('-alt')}</View>
    </View>
  );
}
