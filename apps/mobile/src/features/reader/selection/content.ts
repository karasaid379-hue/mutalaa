// What "Kopyala" and "Paylaş" take from the content (K-58 item 4): slices of unit.text, and the readable address.
import { ayahIndex, createOffsetMap, tryParse } from '@mutalaa/anchors';
import {
  addressRanges,
  copyText,
  loadAyahs,
  loadMeals,
  quranText,
  selectionParts,
  type AddressRange,
  type CopyPart,
  type SqlExecutor,
  type TextSelection,
} from '@mutalaa/reader-core';
import { setStringAsync } from 'expo-clipboard';

import { MEAL_IDS, type MealId } from '@/features/settings';
import { t } from '@/lib/i18n';

import { rangeName, type Surahs } from '../components/page-label';

/** The translation of a meal selection; null for a Quran selection. */
export function selectionMeal(selection: TextSelection): MealId | null {
  const ref = tryParse(selection.segments[0] ?? '')?.anchor;
  return ref?.t === 'meal' ? (MEAL_IDS.find((id) => id === ref.meal) ?? null) : null;
}

/** The last ayah of a range anchor such as `q:20:87-88`. */
function lastOf(range: string, fallback: number): number {
  const ref = tryParse(range)?.anchor;
  return ref?.t === 'qa' ? ref.son : fallback;
}

export interface Copied {
  /** One per ayah; the ayahs of a merged paragraph come once. */
  readonly parts: CopyPart[];
  /** An ayah of a meal selection has no text that can be read: the result is not the whole of it. */
  readonly missing: boolean;
}

/** The texts of the selection. */
export async function copyParts(sql: SqlExecutor, selection: TextSelection): Promise<Copied> {
  const parts = selectionParts(selection);
  const [start] = parts;
  const end = parts.at(-1);
  if (start === undefined || end === undefined) return { parts: [], missing: false };
  const range = { first: ayahIndex(start.sure, start.ayet), last: ayahIndex(end.sure, end.ayet) };

  const meal = selectionMeal(selection);
  if (meal === null) {
    const ayahs = await loadAyahs(sql, range);
    return {
      missing: false,
      parts: parts.map(({ sure, ayet, words }) => ({
        sure,
        first: ayet,
        last: ayet,
        words,
        text: quranText(ayahs[ayahIndex(sure, ayet) - range.first]!, words),
      })),
    };
  }

  const results = await loadMeals(sql, meal, range);
  let missing = false;
  const texts = parts.flatMap(({ sure, ayet, span }): CopyPart[] => {
    const result = results[ayahIndex(sure, ayet) - range.first];
    // An ayah whose text is in the paragraph before it adds nothing.
    if (result?.state === 'birlesik_devam') return [];
    if (result?.state !== 'normal' && result?.state !== 'birlesik') {
      missing = true;
      return [];
    }
    const text =
      span === null ? result.text : createOffsetMap(result.text).slice(span.start, span.end);
    const last = result.state === 'birlesik' ? lastOf(result.range, ayet) : ayet;
    return [{ sure, first: ayet, last, words: null, text }];
  });
  return { parts: texts, missing };
}

function rangeText({ sure, first, last, words }: AddressRange, surahs: Surahs): string {
  const ad = rangeName({ sure, ayet: first }, { sure, ayet: last }, surahs);
  if (words === null) return ad;
  return words.first === words.last
    ? t('secim.kelime', { ad, kelime: words.first })
    : t('secim.kelimeler', { ad, ilk: words.first, son: words.last });
}

/** "Bakara 255, 3–7. kelimeler", with the name of the translation for a meal selection. */
export function selectionAddress(
  parts: readonly CopyPart[],
  surahs: Surahs,
  meal: MealId | null,
): string {
  const adres = addressRanges(parts)
    .map((range) => rangeText(range, surahs))
    .join('; ');
  return meal === null ? adres : t('secim.mealAdresi', { meal: t(`meal.${meal}`), adres });
}

/** "Kopyala" of the word card: the word `q:S:A:i` with its address. */
export async function copyWord(sql: SqlExecutor, anchor: string, surahs: Surahs): Promise<void> {
  const { parts } = await copyParts(sql, { kind: 'kuran', segments: [anchor] });
  await setStringAsync(copyText(parts, selectionAddress(parts, surahs, null)));
}
