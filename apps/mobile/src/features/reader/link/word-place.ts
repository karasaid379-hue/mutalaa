// Where a word stands in the text of its ayah, as a reading place counts it (K-58 item 9).
import { format, tryParse } from '@mutalaa/anchors';
import { offsetRatio, type SqlExecutor } from '@mutalaa/reader-core';

/** The ratio of the first character of `q:S:A:i` and the length of that text; null when the content has no such word. */
export async function wordPlace(
  sql: SqlExecutor,
  word: string,
): Promise<{ ratio: number; length: number } | null> {
  const ref = tryParse(word)?.anchor;
  if (ref?.t !== 'q') return null;
  const ayah = format({ anchor: { t: 'q', sure: ref.sure, ayet: ref.ayet } });
  // length() of SQLite counts code points, as char_start does.
  const row = await sql.get<{ start: number; length: number }>(
    `SELECT w.char_start AS start, length(u.text) AS length FROM quran_word w, unit u
     WHERE w.anchor = ? AND u.anchor = ?`,
    [word, ayah],
  );
  return row === null ? null : { ratio: offsetRatio(row.start, row.length), length: row.length };
}
