// The ayah by ayah form (A24.5; Okuma deneyimi 2): each ayah in Arabic with its meal below it. The Arabic is drawn
// like that of the page, block by block, so its number stands at its end.
import {
  buildPageBlocks,
  mealParagraph,
  pageParagraphs,
  type MealResult,
  type PageBlock,
  type Paragraph,
  type QuranMarker,
  type SegmentedAyah,
} from '@mutalaa/reader-core';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { AyahHighlight } from '../mushaf-c/AyahFlow';
import { entryKey, MealEntry, NoMeal, type MealEntryProps } from './MealEntry';
import { useMeasure } from './measure';
import type { Surahs } from './page-label';
import { Block } from './PageView';

export interface AyahItem {
  readonly ayah: SegmentedAyah['address'];
  readonly blocks: readonly PageBlock[];
  readonly meal: MealResult | undefined;
}

/** Key of the box of one ayah with its meal. */
const itemKey = (ayah: string): string => `oge-${ayah}`;

/** `meals` holds one result for each ayah, or none without a translation. */
export function ayahItems(
  ayahs: readonly SegmentedAyah[],
  markers: readonly QuranMarker[],
  meals: readonly MealResult[],
): readonly AyahItem[] {
  return ayahs.map((ayah, i) => ({
    ayah: ayah.address,
    blocks: buildPageBlocks([ayah], markers),
    meal: meals[i],
  }));
}

/** The paragraphs of the list in reading order: the Arabic of an ayah, then its meal. */
export function ayahParagraphs(items: readonly AyahItem[]): readonly Paragraph[] {
  return items.flatMap(({ ayah, blocks, meal }) => [
    ...pageParagraphs(blocks, itemKey(ayah.anchor)),
    ...(meal === undefined ? [] : [mealParagraph(ayah.anchor, meal, entryKey(ayah.anchor))]),
  ]);
}

type AyahListProps = Pick<MealEntryProps, 'onLink'> &
  Pick<AyahHighlight, 'onWordPress' | 'onEndPress'> & {
    page: number;
    items: readonly AyahItem[];
    surahs: Surahs;
    /**
     * A card above the ayahs. It is drawn inside the list: the ayahs are measured from the top of the list, which has
     * to be the top of the pane.
     */
    notice?: ReactNode;
    /** There is no translation at all. */
    noMeal: boolean;
  };

export function AyahList(props: AyahListProps) {
  const { page, items, surahs, notice, noMeal, onWordPress, onEndPress, onLink } = props;
  const measure = useMeasure();
  return (
    <View testID={`ayet-listesi-${page}`} className="gap-2 overflow-visible py-3">
      {notice}
      {noMeal ? <NoMeal /> : null}
      {items.map(({ ayah, blocks, meal }) => {
        const key = itemKey(ayah.anchor);
        return (
          <View
            key={ayah.anchor}
            testID={key}
            className="gap-2 overflow-visible border-b border-border pb-3"
            onLayout={({ nativeEvent }) =>
              measure?.onBox(key, nativeEvent.layout.y, nativeEvent.layout.height)
            }
          >
            <View className="gap-3 overflow-visible px-2">
              {blocks.map((block) => (
                <Block
                  key={block.key}
                  block={block}
                  surahs={surahs}
                  parent={key}
                  onWordPress={onWordPress}
                  onEndPress={onEndPress}
                />
              ))}
            </View>
            {meal === undefined ? null : (
              <MealEntry ayah={ayah} result={meal} parent={key} onLink={onLink} />
            )}
          </View>
        );
      })}
    </View>
  );
}
