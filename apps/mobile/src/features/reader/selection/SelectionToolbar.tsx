// The toolbar of a selection (K-58 items 2 and 4; Okuma deneyimi 3): what to press next while "Seç" waits, and the
// actions of a finished selection. It is not a sheet. In the mushaf form it shows the first lines of the meal of the
// selected ayah above the actions.
import { ayahIndex, format, tryParse } from '@mutalaa/anchors';
import {
  copyText,
  MAX_SELECTION_AYAHS,
  selectionParts,
  shareMessage,
  type TextSelection,
} from '@mutalaa/reader-core';
import { spacing } from '@mutalaa/ui-tokens/tokens';
import { setStringAsync } from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, useWindowDimensions, View } from 'react-native';

import { useDatabases } from '@/db/DbGate';
import { selectionStudy, wordStudy } from '@/features/crossref';
import type { MealId } from '@/features/settings';
import { linkScheme } from '@/lib/env';
import { t } from '@/lib/i18n';
import { captureError } from '@/lib/telemetry';
import { useAnnounced } from '@/lib/screen-reader';
import { Button, ThemedText, UnverifiedBadge, useFontScale } from '@/lib/ui';

import type { Surahs } from '../components/page-label';
import { useAyahs } from '../hooks/useAyahs';
import { useMeals } from '../hooks/useMeals';
import { useReader } from '../hooks/useReader';
import { ONE_COLUMN_SCALE } from '../layout';
import { copyParts, selectionAddress, selectionMeal } from './content';
import { stopSelecting } from './pick';

/** The toolbar takes at most this part of the height of the screen; with large letters it scrolls. */
const MOST = 0.4;

/** The first lines of the meal of one ayah. */
function MealPreview({ meal, index }: { meal: MealId; index: number }) {
  const meals = useMeals(meal, { first: index, last: index });
  const result = meals.state === 'hazir' ? meals.results[0] : undefined;
  if (result?.state !== 'normal' && result?.state !== 'birlesik') return null;
  return (
    <View className="gap-1">
      {result.approved ? null : <UnverifiedBadge testID="secim-meal-rozet" />}
      <ThemedText testID="secim-meal" rol="aciklama" numberOfLines={3}>
        {result.text}
      </ThemedText>
    </View>
  );
}

/**
 * The one word of a selection, where the card can be opened (K-58 item 2): a selected word, or the only word of a
 * selected ayah, which is written as the ayah.
 */
function useOnlyWord({ kind, segments }: TextSelection): string | null {
  const [first, ...more] = segments;
  const ref = kind === 'kuran' && more.length === 0 ? tryParse(first ?? '')?.anchor : undefined;
  const whole = ref?.t === 'q' && ref.ilk === undefined ? ref : null;
  const index = whole === null ? null : ayahIndex(whole.sure, whole.ayet);
  const ayahs = useAyahs(index === null ? null : { first: index, last: index });
  if (ref?.t !== 'q') return null;
  if (ref.ilk !== undefined) return ref.son === undefined ? first! : null;
  const pieces = ayahs.state === 'hazir' ? ayahs.ayahs[0]?.pieces : undefined;
  return pieces?.filter((piece) => piece.kind === 'kelime').length === 1
    ? format({ anchor: { t: 'q', sure: ref.sure, ayet: ref.ayet, ilk: 1 } })
    : null;
}

function Actions({ selection, surahs }: { selection: TextSelection; surahs: Surahs }) {
  const { sql } = useDatabases().content;
  const [busy, setBusy] = useState(false);
  const [first] = selectionParts(selection);
  const word = useOnlyWord(selection);

  const run = async (share: boolean) => {
    setBusy(true);
    try {
      const { parts, missing } = await copyParts(sql, selection);
      const address = selectionAddress(parts, surahs, selectionMeal(selection));
      if (share) {
        // Closing the share dialog is no error.
        await Share.share({ message: shareMessage(parts, address, linkScheme) });
        if (missing) useReader.setState({ notice: 'secim.eksikMeal' });
      } else {
        await setStringAsync(copyText(parts, address));
        useReader.setState({ notice: missing ? 'secim.eksikMeal' : 'secim.kopyalandi' });
      }
    } catch (error) {
      // The errors of the text checks name the ayah and the rule, never the text.
      captureError(error, { errorKind: 'secim' });
      useReader.setState({ notice: share ? 'secim.paylasilamadi' : 'secim.kopyalanamadi' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        testID="secim-baglantilar"
        label={t('secim.baglantilar')}
        onPress={() =>
          useReader.setState({
            sheet: 'kelime',
            study: selectionStudy(selection, performance.now()),
          })
        }
      />
      {word === null ? null : (
        <Button
          testID="secim-kelime-karti"
          label={t('secim.kelimeKarti')}
          onPress={() =>
            useReader.setState({ sheet: 'kelime', study: wordStudy(word, performance.now()) })
          }
        />
      )}
      <Button
        testID="secim-kopyala"
        label={t('secim.kopyala')}
        disabled={busy}
        onPress={() => void run(false)}
      />
      <Button
        testID="secim-paylas"
        label={t('secim.paylas')}
        disabled={busy}
        onPress={() => void run(true)}
      />
      {first === undefined ? null : (
        <Button
          testID="secim-tefsir"
          label={t('secim.tefsir')}
          onPress={() =>
            router.push({
              pathname: '/oku/tefsir/[sure]/[ayet]',
              params: { sure: String(first.sure), ayet: String(first.ayet) },
            })
          }
        />
      )}
    </>
  );
}

export interface SelectionToolbarProps {
  surahs: Surahs;
  /** The meal to preview above the actions; null when a meal is on the screen anyway. */
  preview: MealId | null;
}

export function SelectionToolbar({ surahs, preview }: SelectionToolbarProps) {
  const selecting = useReader((state) => state.selecting);
  const selection = useReader((state) => state.selection);
  const from = useReader((state) => state.from);
  const notice = useReader((state) => state.notice);
  const { height } = useWindowDimensions();
  const large = useFontScale() >= ONE_COLUMN_SCALE;
  const message = notice === null ? null : t(notice, { sayi: MAX_SELECTION_AYAHS });
  useAnnounced(selecting ? message : null);
  if (!selecting) return null;

  const [first] = selection?.kind === 'kuran' ? selectionParts(selection) : [];
  const hint = selection !== null ? null : from === null ? t('secim.baslangic') : t('secim.bitis');

  return (
    <ScrollView
      testID="secim-cubugu"
      accessibilityLabel={t('secim.eylemler')}
      className="border-t border-border"
      style={{ flexGrow: 0, maxHeight: height * MOST }}
      contentContainerStyle={{ gap: spacing['2'], padding: spacing['2'] }}
    >
      {hint === null ? null : (
        <ThemedText testID="secim-ipucu" accessibilityLiveRegion="polite">
          {hint}
        </ThemedText>
      )}
      {message === null ? null : (
        <ThemedText testID="secim-bildirim" rol="aciklama" accessibilityRole="alert">
          {message}
        </ThemedText>
      )}
      {/* With large letters the actions come first. */}
      {preview !== null && first !== undefined && !large ? (
        <MealPreview meal={preview} index={ayahIndex(first.sure, first.ayet)} />
      ) : null}
      <View className="flex-row flex-wrap items-center gap-2">
        {selection === null ? null : <Actions selection={selection} surahs={surahs} />}
        <Button testID="secim-vazgec" label={t('secim.vazgec')} onPress={stopSelecting} />
      </View>
    </ScrollView>
  );
}
