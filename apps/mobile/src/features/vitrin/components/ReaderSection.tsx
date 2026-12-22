// The parts of the reader come with A24, A25 and A27. Until then: their list and the page turn buttons, whose
// arrows follow the direction of turning (Tasarım sistemi 8).
import { useState } from 'react';
import { View } from 'react-native';

import { BackIcon, ForwardIcon, IconButton, ThemedText } from '@/lib/ui';

import { texts } from '../texts';
import { Section, Target } from './parts';

export type Direction = 'saga' | 'sola';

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
      <View testID="sayfa-cevirici" className="flex-row items-center justify-between">
        {direction === 'saga' ? previous : next}
        <ThemedText rol="aciklama">{texts.okuyucu.sayfa.replace('{no}', String(page))}</ThemedText>
        {direction === 'saga' ? next : previous}
      </View>
    </Section>
  );
}
