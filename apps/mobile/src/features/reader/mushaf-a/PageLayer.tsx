// What a screen reader finds of a page of Mushaf A (K-59 item 9): one element for each ayah, over the rows that draw it.
// On Android no Arabic text is in it, because the phone would stay silent or read it with a Turkish voice (K-57 item
// 13); it says so instead. While "Seç" waits for a word, each word and each end mark is an element.
import { ayahCount, tryParse } from '@mutalaa/anchors';
import {
  ayahOfItem,
  pageBands,
  quranText,
  type DrawnAyahLine,
  type DrawnLine,
  type PageBand,
  type PageSize,
  type SegmentedAyah,
} from '@mutalaa/reader-core';
import { memo, useMemo, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type AccessibilityProps,
  type ViewStyle,
} from 'react-native';

import { t } from '@/lib/i18n';

import { surahShort, surahTitle, type Surahs } from '../components/page-label';
import { useReader } from '../hooks/useReader';
import { useSelectedParts } from '../selection/pick';
import { isPicked, lineTop } from './PageDrawing';
import type { LinedPage } from './usePageLines';

/** What an element of Arabic text says besides its Turkish label. */
function arabic(text: string): AccessibilityProps {
  return Platform.OS === 'ios'
    ? { accessibilityLanguage: 'ar', accessibilityValue: { text } }
    : { accessibilityHint: t('okuyucu.arapcaSessiz') };
}

function labelOf({ kind, anchor }: PageBand, { surahs, secde }: LinedPage): string {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q') return '';
  if (kind === 'besmele') return t('okuyucu.besmele');
  const name = surahTitle(ref.sure, surahs);
  if (kind !== 'ayet') return `${name}, ${t('okuyucu.ayetSayisi', { sayi: ayahCount(ref.sure) })}`;
  const address = t('okuyucu.ayetAdresi', { ad: name, ayet: ref.ayet });
  // The flowing text says it in words behind the ayah (SecdeMarker); here only the sign is drawn.
  return secde.has(anchor) ? `${address}, ${t('okuyucu.secdeAyeti')}` : address;
}

const LAYER_ID = { ayet: 'ayet', sure_adi: 'sure-etiketi', besmele: 'besmele-etiketi' } as const;

/** The words and the marks of a line, each about as wide as it is drawn. */
function LineWords({
  line,
  ayahs,
  surahs,
  style,
  onWordPress,
  onEndPress,
}: {
  line: DrawnAyahLine;
  ayahs: readonly SegmentedAyah[];
  surahs: Surahs;
  style: ViewStyle;
  onWordPress: (word: string) => void;
  onEndPress: (ayah: string) => void;
}) {
  const selected = useSelectedParts('kuran');
  return (
    // `direction` makes Android take the elements from right to left as well.
    <View style={[styles.words, style]}>
      {line.items.map((item) => {
        const anchor = ayahOfItem(item);
        const ayah = ayahs.find(({ address }) => address.anchor === anchor)!;
        const { sure, ayet } = ayah.address;
        const word = item.kind === 'kelime';
        const piece = ayah.pieces.find(
          (each) => each.kind === 'kelime' && each.anchor === item.anchor,
        );
        const no = piece?.kind === 'kelime' ? piece.word : 0;
        const ad = t('okuyucu.tekAyet', { ad: surahShort(sure, surahs), ayet });
        return (
          <Pressable
            key={`${item.kind}-${item.anchor}`}
            testID={`okunur-${word ? 'kelime' : 'ayet-sonu'}-${item.anchor}`}
            accessibilityRole="button"
            accessibilityLabel={
              word ? t('secim.kelime', { ad, kelime: no }) : t('okuyucu.ayetSonu', { no: ayet })
            }
            {...(word && Platform.OS === 'ios' ? arabic(piece!.text) : null)}
            accessibilityState={{ selected: isPicked(item, anchor, selected) }}
            style={{ flexGrow: item.text.length }}
            onPress={() => (word ? onWordPress(item.anchor) : onEndPress(anchor))}
          />
        );
      })}
    </View>
  );
}

/** The ayah as a button: it does what its end mark does, and stays where it is. */
function AyahButton({
  anchor,
  label,
  onPress,
  ...props
}: Omit<ComponentProps<typeof Pressable>, 'onPress'> & {
  anchor: string;
  label: string;
  onPress: (ayah: string) => void;
}) {
  const selected = useSelectedParts('kuran')?.has(anchor) ?? false;
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        onPress(anchor);
        AccessibilityInfo.announceForAccessibility(t('secim.secildi', { ad: label }));
      }}
    />
  );
}

export interface PageLayerProps {
  page: number;
  drawn: LinedPage;
  size: PageSize;
  /** Presses of a screen reader. Left out: the fingers belong to the page, and the elements are only read. */
  onWordPress?: (word: string) => void;
  onEndPress?: (ayah: string) => void;
}

export const PageLayer = memo(function PageLayer({
  page,
  drawn,
  size,
  onWordPress,
  onEndPress,
}: PageLayerProps) {
  const { lines, ayahs, surahs } = drawn;
  const bands = useMemo(() => pageBands(lines), [lines]);
  // Only on the open page: a neighbour would build a hundred elements for nothing.
  const picking = useReader((state) => state.selecting && state.picking && state.page === page);
  const byWord = picking && onWordPress !== undefined && onEndPress !== undefined;
  const place = (from: number, to: number): ViewStyle => ({
    top: lineTop(lines, size, from),
    height: (to - from) * size.rowHeight,
  });

  const bandOf = (band: PageBand) => {
    const { kind, anchor, from, to } = band;
    const ayah = ayahs.find(({ address }) => address.anchor === anchor);
    const shared = {
      testID: `${LAYER_ID[kind]}-${anchor}`,
      accessible: true,
      accessibilityLabel: labelOf(band, drawn),
      style: [styles.band, place(from, to)],
    };
    if (kind !== 'ayet') {
      return (
        <View
          key={`${kind}-${anchor}`}
          {...shared}
          accessibilityRole={kind === 'sure_adi' ? 'header' : undefined}
        />
      );
    }
    const spoken = arabic(ayah === undefined ? '' : quranText(ayah, null));
    return onEndPress === undefined ? (
      <View key={anchor} {...shared} {...spoken} />
    ) : (
      <AyahButton
        key={anchor}
        {...shared}
        {...spoken}
        anchor={anchor}
        label={shared.accessibilityLabel}
        onPress={onEndPress}
      />
    );
  };
  const wordsOf = (line: DrawnLine, row: number) => {
    if (!byWord) return null;
    // From the top down, the headings between the words.
    if (line.kind !== 'ayet') {
      const band = bands.find(({ kind, from }) => kind !== 'ayet' && from === row);
      return band === undefined ? null : bandOf(band);
    }
    return (
      <LineWords
        key={line.line}
        line={line}
        ayahs={ayahs}
        surahs={surahs}
        style={place(row, row + 1)}
        onWordPress={onWordPress}
        onEndPress={onEndPress}
      />
    );
  };
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {byWord ? lines.map(wordsOf) : bands.map(bandOf)}
    </View>
  );
});

const styles = StyleSheet.create({
  band: { position: 'absolute', left: 0, right: 0 },
  words: { position: 'absolute', left: 0, right: 0, direction: 'rtl', flexDirection: 'row' },
});
