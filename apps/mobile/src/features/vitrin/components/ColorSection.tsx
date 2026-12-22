// Every colour of the theme with its contrast, computed here again on the device (A22.5).
import { highlightLabels, type ColorName } from '@mutalaa/ui-tokens/tokens';
import { colors, highlights, type HighlightName, type ThemeName } from '@mutalaa/ui-tokens/tokens';
import { wcagContrast } from 'culori';
import { View } from 'react-native';

import { useTheme, useThemeTokens } from '@/lib/theme';
import { ThemedText } from '@/lib/ui';

import { texts } from '../texts';
import { Section } from './parts';

/** Text or line on a ground, with the threshold of its use; null: decoration only. */
const PAIRS: readonly (readonly [ColorName, ColorName, number | null])[] = [
  ['metin', 'yuzey', 4.5],
  ['metinIkincil', 'yuzey', 4.5],
  ['metinSoluk', 'yuzey', 4.5],
  ['baglanti', 'yuzey', 4.5],
  ['etkin', 'yuzey', 4.5],
  ['isaret', 'yuzey', 4.5],
  ['altinMetin', 'yuzey', 4.5],
  ['sus', 'yuzey', null],
  ['cizgiGuclu', 'yuzey', 3],
  ['baglantiUstu', 'baglanti', 4.5],
  ['isaretUstu', 'isaret', 4.5],
  ['metin', 'yuzeyUst', 4.5],
  ['metin', 'yuzeyCukur', 4.5],
  ['metin', 'secim', 4.5],
  ['metin', 'sesAyet', 4.5],
  ['bolumKuran', 'yuzey', 4.5],
  ['bolumRisale', 'yuzey', 4.5],
  ['cizgi', 'yuzey', null],
];

interface Row {
  id: string;
  name: string;
  on: string;
  ground: string;
  least: number | null;
}

export function rows(theme: ThemeName): Row[] {
  const token = colors[theme];
  const marks = Object.keys(highlights[theme]) as HighlightName[];
  return [
    ...PAIRS.map(([on, ground, least]) => ({
      id: `${on}-${ground}`,
      name: `${ground} ${texts.renk.uzeri} ${on}`,
      on: token[on],
      ground: token[ground],
      least,
    })),
    ...marks.map((mark) => ({
      id: `metin-${mark}`,
      name: `${highlightLabels[mark]} ${texts.renk.uzeri} metin`,
      on: token.metin,
      ground: highlights[theme][mark].zemin,
      least: 4.5,
    })),
    // The underline of a highlight is not text: 3 to 1 is enough.
    ...marks.map((mark) => ({
      id: `cizgi-${mark}`,
      name: `yuzey ${texts.renk.uzeri} ${highlightLabels[mark]} ${texts.renk.cizgisi}`,
      on: highlights[theme][mark].isaret,
      ground: token.yuzey,
      least: 3,
    })),
    ...marks.map((mark) => ({
      id: `cizgi-zemin-${mark}`,
      name: `${highlightLabels[mark]} ${texts.renk.uzeri} ${highlightLabels[mark]} ${texts.renk.cizgisi}`,
      on: highlights[theme][mark].isaret,
      ground: highlights[theme][mark].zemin,
      least: 3,
    })),
  ];
}

export function ColorSection() {
  const theme = useTheme();
  const tokens = useThemeTokens();
  return (
    <Section title={texts.bolum.renkler}>
      {rows(theme).map(({ id, name, on, ground, least }) => {
        const ratio = wcagContrast(on, ground);
        const below = least !== null && ratio < least;
        const note = below ? texts.renk.esikAlti : least === null ? texts.renk.susleme : null;
        return (
          <View
            key={id}
            testID={`renk-${id}`}
            accessible
            className="flex-row items-center gap-3 rounded-sm border p-2"
            style={{ borderColor: below ? tokens.isaret : tokens.cizgi }}
          >
            <View
              className="h-10 w-10 items-center justify-center rounded-sm border border-input"
              style={{ backgroundColor: ground }}
            >
              <View className="h-4 w-4 rounded-full" style={{ backgroundColor: on }} />
            </View>
            <View className="flex-1">
              <ThemedText rol="aciklama">{name}</ThemedText>
              <ThemedText rol="dipnot" ton="metinIkincil">
                {[on, ratio.toFixed(2), note].filter(Boolean).join(' · ')}
              </ThemedText>
            </View>
          </View>
        );
      })}
    </Section>
  );
}
