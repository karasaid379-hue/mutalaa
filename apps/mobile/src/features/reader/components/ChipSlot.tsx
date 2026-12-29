// The one chip slot and the trail of a reader screen (Okuma deneyimi 9). Both show while the jump chain is not empty;
// they only ask the reader to go back (useReader.jump), so they also stand on the other reader screens.
import { router, usePathname } from 'expo-router';
import { useCallback, useState } from 'react';

import { useDatabases } from '@/db/DbGate';
import { readableAddress, BackChip, Breadcrumb } from '@/features/crossref';

import { goBack, stayHere } from '../chain';
import { useSurahs } from '../hooks/useQuranIndex';
import { useReader, type ReturnPoint } from '../hooks/useReader';
import { surahShort, type Surahs } from './page-label';

const NO_SURAHS: Surahs = new Map();

/** "Bakara 255" of an ayah anchor. */
function useAddress(): (anchor: string) => string {
  const surahs = useSurahs().data ?? NO_SURAHS;
  return useCallback(
    (anchor) => readableAddress(anchor, (sure) => surahShort(sure, surahs)),
    [surahs],
  );
}

/** "↩ Okuduğun yere dön" and "Burada kal". */
export function ChipSlot() {
  const { user } = useDatabases();
  const start = useReader((state) => state.returnStack[0]);
  const address = useAddress();
  const pathname = usePathname();
  /** The start of the chain that "Burada kal" could not end. */
  const [failed, setFailed] = useState<ReturnPoint | null>(null);
  if (start === undefined) return null;
  return (
    <BackChip
      place={address(start.place.anchor)}
      failed={failed === start}
      onReturn={() => {
        goBack(0);
        if (pathname !== '/oku') router.dismissTo('/oku');
      }}
      onStay={() => setFailed(stayHere(user) ? null : start)}
    />
  );
}

/** "Bakara 255 › aynı kök › Âl-i İmrân 2". `onBack` closes what the trail stands in, before a place is gone to. */
export function ReaderBreadcrumb({ onBack, hidden }: { onBack?: () => void; hidden?: boolean }) {
  const chain = useReader((state) => state.returnStack);
  const place = useReader((state) => state.place);
  const address = useAddress();
  if (chain.length === 0 || place === null) return null;
  return (
    <Breadcrumb
      hidden={hidden}
      steps={chain.map((entry) => ({
        place: address(entry.place.anchor),
        reason: entry.reason,
        reopens: entry.panel !== null,
      }))}
      current={address(place.anchor)}
      onPlace={(index) => {
        onBack?.();
        goBack(index);
      }}
      // The sheet stays: the panel of that place takes what it shows.
      onReason={(index) => goBack(index, true)}
    />
  );
}
