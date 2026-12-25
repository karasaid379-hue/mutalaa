// Content queries of the Quran reader. All of them read the `core` pack, which is the `main` schema of the content
// connection. Only canonical columns are read: search tables and normalised columns never reach a screen (Test
// stratejisi 5, test 5; test/queries.test.ts checks every statement).
import { ayahAt, tryParse } from '@mutalaa/anchors';
import { mealAnchor, readMeal, readMealAttrs, type MealResult, type MealRow } from './meal.js';
import { MUSHAF_LAYOUT, readPageMap, type PageMapResult, type PageMapRow } from './page-map.js';
import {
  ayahAddress,
  segmentAyah,
  TextIntegrityError,
  type AyahText,
  type SegmentedAyah,
  type WordSlice,
} from './segment.js';
import type { SqlExecutor } from './sql.js';

/** Ayahs by global order (1..6236), both ends included; a PageRange is one. */
export interface AyahRange {
  readonly first: number;
  readonly last: number;
}

export interface SurahInfo {
  readonly no: number;
  readonly name: string;
  readonly name_ar: string;
  readonly ayah_count: number;
}

export type MarkerKind = 'cuz' | 'hizb' | 'rub' | 'secde';

export interface QuranMarker {
  readonly kind: MarkerKind;
  readonly no: number;
  /** Ayah that the part starts with, or the ayah of the prostration. */
  readonly anchor: string;
  /** Only for `secde`: 'recommended' or 'obligatory'. */
  readonly secde_turu: string | null;
}

/** Credit of a source, as the pack carries it (table `attribution`). */
export interface SourceCredit {
  readonly source_id: string;
  readonly title: string;
  readonly version: string | null;
  readonly source_url: string | null;
  readonly required_credit: string;
  /** Full text of the notice, when the source has one (Tanzil). */
  readonly notice_text: string | null;
}

export async function loadPageMap(
  sql: SqlExecutor,
  layout: string = MUSHAF_LAYOUT,
): Promise<PageMapResult> {
  return readPageMap(
    await sql.all<PageMapRow>(
      `SELECT p.page, p.start_anchor, p.end_anchor,
              (SELECT w.ayah_index FROM quran_word w WHERE w.anchor = p.start_anchor) AS start_ayah,
              (SELECT MAX(w.word) FROM quran_word e JOIN quran_word w ON w.ayah_index = e.ayah_index
                WHERE e.anchor = p.end_anchor) AS end_words
         FROM page_map p
        WHERE p.layout = ? AND p.volume IS NULL AND p.line IS NULL
        ORDER BY p.page`,
      [layout],
    ),
  );
}

/** The ayahs of a range, cut into pieces. Throws TextIntegrityError when one of them is missing or damaged. */
export async function loadAyahs(
  sql: SqlExecutor,
  { first, last }: AyahRange,
): Promise<SegmentedAyah[]> {
  const [ayahs, words] = await Promise.all([
    sql.all<AyahText & { ayah_index: number }>(
      `SELECT anchor, ayah_first AS ayah_index, text FROM unit
        WHERE kind = 'ayet' AND ayah_first BETWEEN ? AND ? ORDER BY ayah_first`,
      [first, last],
    ),
    sql.all<WordSlice & { ayah_index: number }>(
      `SELECT anchor, ayah_index, word, char_start, char_end, text_uthmani FROM quran_word
        WHERE ayah_index BETWEEN ? AND ? ORDER BY ayah_index, word`,
      [first, last],
    ),
  ]);
  const wordsOf = new Map<number, WordSlice[]>();
  for (const word of words) {
    const list = wordsOf.get(word.ayah_index);
    if (list === undefined) wordsOf.set(word.ayah_index, [word]);
    else list.push(word);
  }
  const out: SegmentedAyah[] = [];
  for (let index = first; index <= last; index++) {
    const { sure, ayet } = ayahAt(index);
    const row = ayahs[index - first];
    if (row?.ayah_index !== index || ayahAddress(row.anchor).index !== index) {
      throw new TextIntegrityError(`q:${sure}:${ayet}`, 'ayet_eksik');
    }
    out.push(segmentAyah(row, wordsOf.get(index) ?? []));
  }
  return out;
}

/** All surahs in order; empty when the pack has no surah names. */
export function loadSurahs(sql: SqlExecutor): Promise<SurahInfo[]> {
  return sql.all<SurahInfo>('SELECT no, name, name_ar, ayah_count FROM sure ORDER BY no');
}

export function loadSurah(sql: SqlExecutor, no: number): Promise<SurahInfo | null> {
  return sql.get<SurahInfo>('SELECT no, name, name_ar, ayah_count FROM sure WHERE no = ?', [no]);
}

/** Starts of the juz and prostration ayahs in a range, in reading order. */
export function loadMarkers(sql: SqlExecutor, { first, last }: AyahRange): Promise<QuranMarker[]> {
  return sql.all<QuranMarker>(
    `SELECT m.kind, m.no, m.anchor, m.secde_turu
       FROM quran_marker m JOIN unit u ON u.anchor = m.anchor
      WHERE m.kind IN ('cuz', 'secde') AND u.ayah_first BETWEEN ? AND ?
      ORDER BY u.ayah_first, m.kind`,
    [first, last],
  );
}

/** Every marker of one kind, for the index. */
export function loadMarkersOfKind(sql: SqlExecutor, kind: MarkerKind): Promise<QuranMarker[]> {
  return sql.all<QuranMarker>(
    'SELECT kind, no, anchor, secde_turu FROM quran_marker WHERE kind = ? ORDER BY no',
    [kind],
  );
}

/** Ids of the translations in the pack (`elmalili` in `meal:elmalili:2:255`), in anchor order. */
export async function listMeals(sql: SqlExecutor): Promise<string[]> {
  const meals: string[] = [];
  // One index seek per translation. ';' is the character after ':', so the next seek starts behind the last one.
  let after = 'meal:';
  for (;;) {
    const row = await sql.get<{ anchor: string }>(
      `SELECT anchor FROM unit WHERE anchor > ? AND anchor < 'meal;' ORDER BY anchor LIMIT 1`,
      [after],
    );
    if (row === null) return meals;
    const ref = tryParse(row.anchor)?.anchor;
    if (ref?.t !== 'meal') throw new Error(`Meal capasi gecersiz: ${row.anchor}`);
    meals.push(ref.meal);
    after = `meal:${ref.meal};`;
  }
}

function mealRows(sql: SqlExecutor, anchors: readonly string[]): Promise<MealRow[]> {
  return sql.all<MealRow>(
    `SELECT anchor, text, attrs, approved, ayah_first, ayah_last FROM unit
      WHERE kind = 'meal' AND anchor IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(anchors)],
  );
}

/** One result for each ayah of the range, in order. A carrier outside the range is read too. */
export async function loadMeals(
  sql: SqlExecutor,
  meal: string,
  { first, last }: AyahRange,
): Promise<MealResult[]> {
  const ayahs = Array.from({ length: last - first + 1 }, (_, i) => ayahAt(first + i));
  const rows = new Map<string, MealRow>();
  const anchors = ayahs.map(({ sure, ayet }) => mealAnchor(meal, sure, ayet));
  for (const row of await mealRows(sql, anchors)) rows.set(row.anchor, row);

  const carriers = new Set<string>();
  for (const row of rows.values()) {
    const carrier = readMealAttrs(row.attrs)?.birlesik_ile;
    if (carrier !== undefined && !rows.has(carrier)) carriers.add(carrier);
  }
  if (carriers.size > 0) {
    for (const row of await mealRows(sql, [...carriers])) rows.set(row.anchor, row);
  }
  return ayahs.map((ayah) => readMeal(meal, ayah, rows));
}

const CREDIT = `SELECT source_id, title, version, source_url, required_credit, notice_text FROM attribution`;

/** Credits of every source of the pack. */
export function loadSourceCredits(sql: SqlExecutor): Promise<SourceCredit[]> {
  return sql.all<SourceCredit>(`${CREDIT} ORDER BY source_id`);
}

export function loadSourceCredit(sql: SqlExecutor, sourceId: string): Promise<SourceCredit | null> {
  return sql.get<SourceCredit>(`${CREDIT} WHERE source_id = ?`, [sourceId]);
}
