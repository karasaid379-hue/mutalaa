// The two lookups that go by a search key (K-58 item 6): the same words in another unit, and the root of a Turkish
// form. A normalised column is used in a condition only; what is selected is an anchor or a root number.
// test/queries.test.ts keeps the two column lists exactly as they are.
import type { SqlExecutor } from '../sql.js';

/** Units of one kind whose search row has the words of `match` (an FTS5 expression of packages/search). */
export async function anchorsWithWords(
  sql: SqlExecutor,
  match: string,
  kind: 'ayet' | 'meal',
): Promise<string[]> {
  const rows = await sql.all<{ anchor: string }>(
    `SELECT u.anchor FROM unit_fts JOIN unit u ON u.rowid = unit_fts.rowid
      WHERE unit_fts MATCH ? AND u.kind = ?`,
    [match, kind],
  );
  return rows.map((row) => row.anchor);
}

export interface TurkishRoot {
  readonly root_id: number;
  readonly etymological_only: number;
}

/** Roots of a Turkish word form; `key` is the narrow key of packages/search and `words` a checked schema name. */
export function rootsOfForm(sql: SqlExecutor, words: string, key: string): Promise<TurkishRoot[]> {
  return sql.all<TurkishRoot>(
    `SELECT l.root_id, l.etymological_only FROM ${words}.tr_form f
       JOIN ${words}.lemma l ON l.id = f.tr_lemma_id
      WHERE f.key_narrow = ? AND l.root_id IS NOT NULL`,
    [key],
  );
}
