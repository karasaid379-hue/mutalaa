// Translation of an ayah (K-49 item 8; K-57 item 8). One paragraph may belong to several ayahs: the first one carries
// the text (attrs.kapsam), the others are empty units that name it (attrs.birlesik_ile). The paragraph is shown once.
import { ayahIndex, format, tryParse } from '@mutalaa/anchors';

/** Row of `unit`, kind `meal`. */
export interface MealRow {
  readonly anchor: string;
  readonly text: string;
  readonly attrs: string | null;
  readonly approved: number;
  readonly ayah_first: number | null;
  readonly ayah_last: number | null;
}

export type MealFault =
  /** attrs is not a JSON object, or its anchors do not fit this unit. */
  | 'oznitelik'
  /** ayah_first and ayah_last do not fit the anchor or the merged range. */
  | 'aralik'
  /** Empty text without a carrier, or a text next to one. */
  | 'metin'
  /** The unit that is named as the carrier does not cover this ayah. */
  | 'tasiyan';

interface MealBase {
  /** Anchor of the unit of this ayah. */
  readonly anchor: string;
}

export interface MealText extends MealBase {
  readonly text: string;
  /** false: the "dogrulanmamis" badge is shown. */
  readonly approved: boolean;
}

export type MealResult =
  | (MealText & { readonly state: 'normal' })
  /** `range` is the anchor of the ayahs that share the text, for example `q:20:87-88`. */
  | (MealText & { readonly state: 'birlesik'; readonly range: string })
  /** No text: a link to the ayah that carries it. */
  | (MealBase & {
      readonly state: 'birlesik_devam';
      readonly approved: boolean;
      readonly carrier: {
        readonly anchor: string;
        readonly ayah: string;
        readonly sure: number;
        readonly ayet: number;
      };
    })
  /** The pack has no text for this ayah. `carrier` is set when the unit is there but the unit it names is not. */
  | (MealBase & { readonly state: 'eksik'; readonly carrier: string | null })
  | (MealBase & { readonly state: 'bozuk'; readonly reason: MealFault });

export interface MealAttrs {
  readonly kapsam?: string;
  readonly birlesik_ile?: string;
}

/** null when attrs is not a JSON object or has a value of another type. */
export function readMealAttrs(json: string | null): MealAttrs | null {
  if (json === null) return {};
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { kapsam, birlesik_ile } = value as Record<string, unknown>;
  if (kapsam !== undefined && typeof kapsam !== 'string') return null;
  if (birlesik_ile !== undefined && typeof birlesik_ile !== 'string') return null;
  return {
    ...(kapsam !== undefined && { kapsam }),
    ...(birlesik_ile !== undefined && { birlesik_ile }),
  };
}

export function mealAnchor(meal: string, sure: number, ayet: number): string {
  return format({ anchor: { t: 'meal', meal, sure, ayet } });
}

/** `rows` holds the units of the ayahs in question and the units that they name as carriers, by anchor. */
export function readMeal(
  meal: string,
  { sure, ayet }: { readonly sure: number; readonly ayet: number },
  rows: ReadonlyMap<string, MealRow>,
): MealResult {
  const anchor = mealAnchor(meal, sure, ayet);
  const row = rows.get(anchor);
  if (row === undefined) return { state: 'eksik', anchor, carrier: null };

  const broken = (reason: MealFault) => ({ state: 'bozuk', anchor, reason }) as const;
  const index = ayahIndex(sure, ayet);
  const approved = row.approved === 1;
  const attrs = readMealAttrs(row.attrs);
  if (attrs === null) return broken('oznitelik');
  if (row.ayah_first !== index) return broken('aralik');

  if (attrs.birlesik_ile !== undefined) {
    if (attrs.kapsam !== undefined) return broken('oznitelik');
    if (row.text !== '') return broken('metin');
    if (row.ayah_last !== index) return broken('aralik');
    const named = tryParse(attrs.birlesik_ile);
    if (named?.anchor.t !== 'meal' || named.span !== undefined) return broken('oznitelik');
    const from = named.anchor;
    if (from.meal !== meal || from.sure !== sure || from.ayet >= ayet) return broken('oznitelik');
    // An unapproved carrier does not enter a public pack: there is nothing to show, the data is not wrong.
    if (!rows.has(attrs.birlesik_ile)) {
      return { state: 'eksik', anchor, carrier: attrs.birlesik_ile };
    }
    const carrier = readMeal(meal, from, rows);
    if (carrier.state !== 'birlesik') return broken('tasiyan');
    const range = tryParse(carrier.range)?.anchor;
    if (range?.t !== 'qa' || ayet > range.son) return broken('tasiyan');
    const ayah = format({ anchor: { t: 'q', sure, ayet: from.ayet } });
    return {
      state: 'birlesik_devam',
      anchor,
      approved,
      carrier: { anchor: carrier.anchor, ayah, sure, ayet: from.ayet },
    };
  }

  if (row.text === '') return broken('metin');
  if (attrs.kapsam === undefined) {
    if (row.ayah_last !== index) return broken('aralik');
    return { state: 'normal', anchor, text: row.text, approved };
  }
  const range = tryParse(attrs.kapsam)?.anchor;
  if (range?.t !== 'qa' || range.sure !== sure || range.ilk !== ayet) return broken('oznitelik');
  if (row.ayah_last !== ayahIndex(sure, range.son)) return broken('aralik');
  return { state: 'birlesik', anchor, text: row.text, approved, range: attrs.kapsam };
}
