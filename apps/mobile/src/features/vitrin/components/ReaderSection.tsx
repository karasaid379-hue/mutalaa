// The parts of the reader: the end of an ayah and page 1 of Mod C (A24.3), the page turn buttons, whose arrows follow
// the direction of turning (Tasarım sistemi 8), and the list of what comes with A24, A25 and A27.
import { useState } from 'react';
import { View } from 'react-native';

import { AyahMarker, MushafPage, QuranText } from '@/features/reader';
import { BackIcon, ForwardIcon, IconButton, ThemedText } from '@/lib/ui';

import { texts } from '../texts';
import { Section, Target } from './parts';

export type Direction = 'saga' | 'sola';

const MARKERS = [
  { id: 'normal', active: false, secde: false },
  { id: 'etkin', active: true, secde: false },
  { id: 'secde', active: false, secde: true },
] as const;

export function ReaderSection({ direction, targets }: { direction: Direction; targets: boolean }) {
  const [page, setPage] = useState(1);
  const previous = (
    <Target show={targets}>
      <IconButton
        testID="onceki-sayfa"
        icon={direction === 'saga' ? BackIcon : ForwardIcon}
        label={texts.okuyucu.oncekiSayfa}
        onPress={() => setPage((value) => Math.max(1, value - 1))}
      />
    </Target>
  );
  const next = (
    <Target show={targets}>
      <IconButton
        testID="sonraki-sayfa"
        icon={direction === 'saga' ? ForwardIcon : BackIcon}
        label={texts.okuyucu.sonrakiSayfa}
        onPress={() => setPage((value) => value + 1)}
      />
    </Target>
  );
  return (
    <Section title={texts.bolum.okuyucu}>
      <ThemedText rol="aciklama" ton="metinIkincil">
        {texts.okuyucu.aciklama}
      </ThemedText>
      {texts.okuyucu.parcalar.map((part) => (
        <ThemedText key={part} rol="aciklama">
          {part}
        </ThemedText>
      ))}
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.ayetIsareti}
      </ThemedText>
      <View className="flex-row justify-around">
        {MARKERS.map(({ id, active, secde }) => (
          <View key={id} className="items-center">
            <ThemedText rol="etiket" ton="metinIkincil">
              {texts.okuyucu.durumlar[id]}
            </ThemedText>
            <QuranText center>
              <AyahMarker testID={`isaret-${id}`} ayet={1} active={active} secde={secde} />
            </QuranText>
          </View>
        ))}
      </View>
      <View testID="sayfa-cevirici" className="flex-row items-center justify-between">
        {direction === 'saga' ? previous : next}
        <ThemedText rol="aciklama">{texts.okuyucu.sayfa.replace('{no}', String(page))}</ThemedText>
        {direction === 'saga' ? next : previous}
      </View>
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.birinciSayfa}
      </ThemedText>
      {/* Without a Quran in core the page says so itself; the showcase goes on. */}
      <MushafPage page={1} />
    </Section>
  );
}
