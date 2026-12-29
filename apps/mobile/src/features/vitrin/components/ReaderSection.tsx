// The parts of the reader: the end of an ayah and page 1 of Mod C (A24.3), the page turn buttons, whose arrows follow
// the direction of turning (Tasarım sistemi 8), the word card, a row of the panel with the labels of confidence, the
// trail and the chip of the way back (A25), and the list of what comes with A27.
import { useState } from 'react';
import { View } from 'react-native';

import { ConfidenceBadge, LinkResult, BackChip, Breadcrumb, WordCard } from '@/features/crossref';
import { AyahMarker, MushafPage, QuranText } from '@/features/reader';
import { BackIcon, ForwardIcon, IconButton, ThemedText } from '@/lib/ui';

import { texts } from '../texts';
import { Section, Target } from './parts';

export type Direction = 'saga' | 'sola';

/** A made-up target: the row is shown with no content text. */
const ROW = {
  key: 'meal:elmalili:1:1',
  open: 'meal:elmalili:1:1',
  group: 'meal',
  reasons: [{ type: 'yapisal', rootId: null, lemmaId: null, subtype: null }],
  cls: 'kesin',
  score: 1,
  folded: false,
  order: 1,
  lemmas: [],
} as const;

const NO_NAMES = { roots: new Map<number, string>(), lemmas: new Map<number, string>() };

const ignore = () => {};
const copied = async () => {};

const CLASSES = ['kesin', 'sozluk', 'ifade', 'yuksek', 'orta', 'dusuk', 'aday', 'makine'] as const;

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
        {texts.okuyucu.kelimeKarti}
      </ThemedText>
      {/* Read from core, as the page below; without a Quran the card says so itself. */}
      <WordCard
        anchor="q:1:1:1"
        pack={null}
        surahName={() => texts.okuyucu.ornekYer}
        arabic={QuranText}
        openedAt={0}
        onExplore={ignore}
        onTafsir={ignore}
        onCopy={copied}
      />
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.baglantiSatiri}
      </ThemedText>
      <LinkResult
        result={ROW}
        text={{ text: texts.okuyucu.ornekSatir, marks: [{ start: 0, end: 6 }], approved: false }}
        names={NO_NAMES}
        surahName={() => texts.okuyucu.ornekYer}
        arabic={QuranText}
        onJump={ignore}
      />
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.guvenEtiketleri}
      </ThemedText>
      <View className="flex-row flex-wrap gap-2">
        {CLASSES.map((cls) => (
          <ConfidenceBadge key={cls} cls={cls} />
        ))}
      </View>
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.kirintiIzi}
      </ThemedText>
      <Breadcrumb
        steps={[
          { place: texts.okuyucu.ornekYer, reason: texts.okuyucu.ornekGerekce, reopens: true },
        ]}
        current={texts.okuyucu.ornekYer}
        onPlace={ignore}
        onReason={ignore}
      />
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.geriDonus}
      </ThemedText>
      <BackChip place={texts.okuyucu.ornekYer} failed={false} onReturn={ignore} onStay={ignore} />
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {texts.okuyucu.birinciSayfa}
      </ThemedText>
      {/* Without a Quran in core the page says so itself; the showcase goes on. */}
      <MushafPage page={1} />
    </Section>
  );
}
