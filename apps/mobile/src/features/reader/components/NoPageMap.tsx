// A `core` without a complete page map (K-57 item 4): the mushaf form closes with an explanation. The reader chooses
// the ayah by ayah form; nothing changes by itself, and the reading position stays. A place asked for meanwhile (the
// index, a step back of the jump chain) is kept and written: "Âyet âyet oku" opens at it.
import { ayahAddress, type ReadingPlace, type SurahInfo } from '@mutalaa/reader-core';
import { useCallback } from 'react';
import { AccessibilityInfo, ScrollView } from 'react-native';

import { useDatabases } from '@/db/DbGate';
import { useSettings } from '@/features/settings';
import { t } from '@/lib/i18n';
import { Button, EmptyState, ThemedText } from '@/lib/ui';

import { backArrival } from '../chain';
import { useJump } from '../hooks/useJump';
import { useSurahs } from '../hooks/useQuranIndex';
import { useReader, type Jump, type ReaderState } from '../hooks/useReader';
import { savePosition } from '../reading-position';
import { rangeName } from './page-label';

const NO_SURAHS: ReadonlyMap<number, SurahInfo> = new Map();

const placeOf = ({ anchor, ratio, view }: ReadingPlace) => ({
  anchor,
  offsetRatio: ratio,
  view,
});

export function NoPageMap({ onRetry }: { onRetry: () => void }) {
  const { user } = useDatabases();
  const surahs = useSurahs().data ?? NO_SURAHS;
  const place = useReader((state) => state.place);
  const nameOf = useCallback(
    (anchor: string) => {
      const address = ayahAddress(anchor);
      return t('okuyucu.konumDuyurusu', { aralik: rangeName(address, address, surahs) });
    },
    [surahs],
  );

  const keep = useCallback(
    (jump: Jump) => {
      let place: ReadingPlace;
      let state: Partial<ReaderState> = {};
      if (jump.kind === 'geri') {
        const back = backArrival(jump);
        if (back === null) return;
        place = back.target;
        state = back.state;
      } else {
        place = { anchor: jump.anchor, ratio: 0, view: 'mushaf-c' };
      }
      // Without a page: the reader derives it, or the group of ayahs, from the place when it opens.
      useReader.setState({ ...state, page: null, place });
      if (useReader.getState().returnStack.length === 0) {
        savePosition(user, { ...placeOf(place), page: null });
      }
      AccessibilityInfo.announceForAccessibility(nameOf(place.anchor));
    },
    [nameOf, user],
  );
  // A link stays asked for until the reader is there: it needs a place to come back to.
  useJump(keep, 'atlama');

  return (
    // With large letters the buttons stay in reach.
    <ScrollView testID="okuyucu-hata-kaydirici">
      <EmptyState
        testID="okuyucu-hata"
        title={t('hata.baslik')}
        description={t('okuyucu.sayfaBilgisiYok')}
      >
        {place === null ? null : (
          <ThemedText testID="okuyucu-konum" rol="aciklama">
            {nameOf(place.anchor)}
          </ThemedText>
        )}
        <Button
          testID="ayet-ayet-oku"
          variant="default"
          label={t('okuyucu.ayetAyetOku')}
          onPress={() => useSettings.getState().update({ readingLayout: 'ayet_ayet' })}
        />
        <Button testID="okuyucu-yeniden-dene" label={t('hata.yenidenDene')} onPress={onRetry} />
      </EmptyState>
    </ScrollView>
  );
}
