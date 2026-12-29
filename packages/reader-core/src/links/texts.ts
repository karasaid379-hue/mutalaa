// Texts of the panel rows that are on screen: the canonical text of the unit (core) and the words to emphasise.
import { createOffsetMap, tryParse } from '@mutalaa/anchors';
import { normalizeAr, normalizeTr } from '@mutalaa/search';
import { opensWithBesmele } from '../segment.js';
import type { SqlExecutor } from '../sql.js';
import { wordRanges, type CodePointRange } from '../turkish-words.js';
import type { LinkResult } from './model.js';

export interface RowText {
  readonly text: string;
  readonly marks: readonly CodePointRange[];
  /** An unapproved unit is shown with its badge (K-42 item 5). */
  readonly approved: boolean;
}

const marksFor = (count: number): string => Array.from({ length: count }, () => '?').join(', ');

/** Comparison key of one word; a word is either Turkish or Arabic. */
const keyOf = (word: string): string => normalizeTr(word, 'genis') || normalizeAr(word);

/** Words of `text` that are among the words of `selected`. */
function sameWordsIn(text: string, selected: string): CodePointRange[] {
  const keys = new Set(selected.split(' ').map(keyOf));
  keys.delete('');
  const map = createOffsetMap(text);
  return wordRanges(text).filter((word) => keys.has(keyOf(map.slice(word.start, word.end))));
}

/** The anchor of the first word of a row whose text starts with the unnumbered besmele; null for the others. */
function firstWordAfterBesmele(key: string): string | null {
  const ref = tryParse(key)?.anchor;
  return ref?.t === 'q' && opensWithBesmele(ref.sure, ref.ayet) ? `${key}:1` : null;
}

/**
 * Text and marks of each row, by its key; a row whose unit is not in core has none. `selected` is the text that was
 * looked up, so that a row found by the same words shows them.
 */
export async function loadRowTexts(
  sql: SqlExecutor,
  rows: readonly LinkResult[],
  selected = '',
): Promise<Map<string, RowText>> {
  if (rows.length === 0) return new Map();
  const keys = rows.map((row) => row.key);
  // The words that a row opens, and the first word of an ayah whose text starts with the besmele.
  const words = rows.flatMap((row) => {
    const open = row.open === row.key ? [] : [row.open];
    const first = row.reasons.some((reason) => reason.type === 'ifade')
      ? firstWordAfterBesmele(row.key)
      : null;
    return first === null ? open : [...open, first];
  });
  const [units, spans] = await Promise.all([
    sql.all<{ anchor: string; text: string; approved: number }>(
      `SELECT anchor, text, approved FROM unit WHERE anchor IN (${marksFor(keys.length)})`,
      keys,
    ),
    words.length === 0
      ? Promise.resolve([])
      : sql.all<{ anchor: string; char_start: number; char_end: number }>(
          `SELECT anchor, char_start, char_end FROM quran_word WHERE anchor IN (${marksFor(words.length)})`,
          words,
        ),
  ]);
  const texts = new Map(units.map((unit) => [unit.anchor, unit]));
  const spanOf = new Map(spans.map((s) => [s.anchor, { start: s.char_start, end: s.char_end }]));

  return new Map(
    rows.flatMap((row): Array<[string, RowText]> => {
      const unit = texts.get(row.key);
      if (unit === undefined) return [];
      const { text } = unit;
      const marks: CodePointRange[] = [];
      const span = spanOf.get(row.open);
      if (span !== undefined && row.open !== row.key) marks.push(span);
      else if (row.reasons.some((reason) => reason.type === 'ifade')) {
        const from = spanOf.get(firstWordAfterBesmele(row.key) ?? '')?.start ?? 0;
        marks.push(...sameWordsIn(text, selected).filter((mark) => mark.start >= from));
      }
      return [[row.key, { text, marks, approved: unit.approved === 1 }]];
    }),
  );
}
