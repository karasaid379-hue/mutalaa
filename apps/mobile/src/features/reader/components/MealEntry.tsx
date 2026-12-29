// The meal of one ayah (A24.5; K-57 item 8): its reference, the "doğrulanmamış" badge and the text; or the link to the
// merged paragraph that carries it; or what is wrong with it. Nothing is left out silently.
import { createOffsetMap, format, tryParse } from '@mutalaa/anchors';
import {
  mealKey,
  wordRanges,
  type AyahAddress,
  type MealResult,
  type SelectionPart,
} from '@mutalaa/reader-core';
import { spacing, typography } from '@mutalaa/ui-tokens/tokens';
import type { ReactNode } from 'react';
import {
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import { useSettings } from '@/features/settings';
import { t } from '@/lib/i18n';
import { useScreenReader } from '@/lib/screen-reader';
import { useThemeTokens } from '@/lib/theme';
import { textStyle, ThemedText, UnverifiedBadge } from '@/lib/ui';

import { broughtBarsBack } from '../bars';
import { useReader } from '../hooks/useReader';
import { touch, useSelectedParts } from '../selection/pick';
import { useMeasure } from './measure';
import { ayahRef, mealRef } from './page-label';

/** Key of the box of an entry, which its paragraph opens with. */
export const entryKey = (ayah: string): string => `kap-${ayah}`;

/** The size of the meal text for the chosen Turkish scale; the system font size comes on top. */
function useMealType() {
  const scale = useSettings((state) => state.turkishScale);
  const fontSize = textStyle('okuma-tr').fontSize * scale;
  return { fontSize, lineHeight: Math.round(fontSize * typography['okuma-tr'].lineRatio) };
}

/** The paragraph as spans of its words, for "Seç" (K-58 item 3); between them the text stays as it is. */
function SelectableWords({
  anchor,
  text,
  part,
}: {
  /** Anchor of the unit: `meal:elmalili:2:255`. */
  anchor: string;
  text: string;
  part: SelectionPart | undefined;
}) {
  const tokens = useThemeTokens();
  const screenReader = useScreenReader();
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'meal') return text;
  const { meal, sure, ayet } = ref;
  const ayah = format({ anchor: { t: 'q', sure, ayet } });
  const map = createOffsetMap(text);
  const out: ReactNode[] = [];
  let at = 0;
  for (const { start, end } of wordRanges(text)) {
    if (start > at) out.push(map.slice(at, start));
    const picked =
      part !== undefined &&
      (part.span === null || (start < part.span.end && end > part.span.start));
    out.push(
      <Text
        key={start}
        testID={`${mealKey(ayah)}-${start}`}
        accessibilityState={picked ? { selected: true } : undefined}
        onPress={() => {
          if (!broughtBarsBack(screenReader)) {
            touch({ kind: 'meal', point: { meal, sure, ayet, text, start, end } });
          }
        }}
        style={
          picked ? { backgroundColor: tokens.secim, textDecorationLine: 'underline' } : undefined
        }
      >
        {map.slice(start, end)}
      </Text>,
    );
    at = end;
  }
  if (at < map.length) out.push(map.slice(at, map.length));
  return out;
}

export interface MealEntryProps {
  ayah: AyahAddress;
  result: MealResult;
  /** The ayah that is marked in both panes. */
  active?: boolean;
  /** Key of the box around the entry, when it does not stand in the pane itself. */
  parent?: string;
  /** A press on the entry shows the ayah in the page; only beside the page. */
  onPress?: (ayah: string) => void;
  /** The link to the paragraph that carries a merged meal. */
  onLink: (carrier: string) => void;
}

export function MealEntry({
  ayah,
  result,
  active = false,
  parent,
  onPress,
  onLink,
}: MealEntryProps) {
  const tokens = useThemeTokens();
  const type = useMealType();
  const measure = useMeasure();
  const selecting = useReader((state) => state.selecting);
  const selected = useSelectedParts('meal');
  const { anchor } = ayah;
  const box = entryKey(anchor);
  const key = mealKey(anchor);

  const laid =
    (name: string, inside: string | undefined) =>
    ({ nativeEvent }: LayoutChangeEvent) =>
      measure?.onBox(name, nativeEvent.layout.y, nativeEvent.layout.height, inside);
  const onTextLayout: NonNullable<TextProps['onTextLayout']> = ({ nativeEvent }) =>
    measure?.onLines(
      key,
      nativeEvent.lines.map(({ text, y, height }) => ({ text, y, height })),
    );

  // Colour does not stand alone: the line at the side says it too.
  const mark: ViewStyle = {
    borderLeftWidth: spacing['0.5'],
    borderLeftColor: active ? tokens.etkin : 'transparent',
    backgroundColor: active ? tokens.sesAyet : undefined,
  };

  const badge =
    result.state === 'eksik' || result.state === 'bozuk' || result.approved ? null : (
      <UnverifiedBadge testID={`meal-dogrulanmamis-${anchor}`} />
    );
  const heading = (
    <View className="flex-row flex-wrap items-center gap-2">
      <ThemedText rol="alt-baslik" ton="metinIkincil" testID={`meal-etiket-${anchor}`}>
        {mealRef(ayah, result)}
      </ThemedText>
      {badge}
    </View>
  );

  let body;
  if (result.state === 'normal' || result.state === 'birlesik') {
    body = (
      <ThemedText
        testID={key}
        rol="okuma-tr"
        style={type}
        onLayout={laid(key, box)}
        onTextLayout={onTextLayout}
      >
        {selecting ? (
          <SelectableWords anchor={result.anchor} text={result.text} part={selected?.get(anchor)} />
        ) : (
          result.text
        )}
      </ThemedText>
    );
  } else if (result.state === 'birlesik_devam') {
    const link = t('meal.ileBirlikte', { ayet: ayahRef(result.carrier) });
    body = (
      <Pressable
        testID={`meal-bagli-${anchor}`}
        accessibilityRole="link"
        accessibilityLabel={link}
        className="min-h-[48px] justify-center self-start"
        onLayout={laid(key, box)}
        onPress={() => onLink(result.carrier.ayah)}
      >
        <ThemedText ton="baglanti" className="underline">
          {link}
        </ThemedText>
      </Pressable>
    );
  } else {
    body = (
      <ThemedText
        testID={`meal-${result.state}-${anchor}`}
        ton="metinIkincil"
        onLayout={laid(key, box)}
      >
        {t(result.state === 'eksik' ? 'meal.eksik' : 'meal.bozuk')}
      </ThemedText>
    );
  }

  const shared = {
    testID: `meal-ayet-${anchor}`,
    className: 'gap-1 px-3 py-2',
    style: mark,
    onLayout: laid(box, parent),
  };
  // A link inside a pressable entry would be out of reach for a screen reader, which reads the entry as one; so would
  // the words that "Seç" asks for.
  return onPress === undefined || selecting || result.state === 'birlesik_devam' ? (
    <View {...shared}>
      {heading}
      {body}
    </View>
  ) : (
    <Pressable
      {...shared}
      accessibilityRole="button"
      accessibilityHint={t('okuyucu.sayfadaGoster')}
      accessibilityState={{ selected: active }}
      onPress={() => onPress(anchor)}
    >
      {heading}
      {body}
    </Pressable>
  );
}

/** The card for a content without any translation. */
export function NoMeal() {
  return (
    <View testID="meal-yok" className="m-3 gap-2 rounded-md border border-input bg-muted p-4">
      <ThemedText rol="alt-baslik" accessibilityRole="header">
        {t('meal.yokBaslik')}
      </ThemedText>
      <ThemedText rol="aciklama">{t('meal.yokAciklama')}</ThemedText>
    </View>
  );
}
