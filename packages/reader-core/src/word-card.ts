// What the word card shows from the `kelime-kok` pack (K-58 item 5). The Arabic word itself is not read here: it is a
// slice of unit.text (segment.ts). Without the pack the card does not call this.
import { checkedSchema } from './schema.js';
import type { SqlExecutor } from './sql.js';

export type CardFlavor = 'dev' | 'internal' | 'public';

export type WordMeaning =
  /** `approved` false only outside `public`: shown with the "doğrulanmamış" badge. */
  | { readonly state: 'var'; readonly text: string; readonly approved: boolean }
  /** "Anlam henüz onaylanmadı". */
  | { readonly state: 'onay_bekliyor' };

export interface WordInfo {
  readonly root: {
    readonly id: number;
    readonly letters: string;
    /** "Bu kök Kur'an'da N yerde geçer". */
    readonly occurrences: number;
  } | null;
  readonly lemma: { readonly id: number; readonly text: string } | null;
  readonly pos: string | null;
  readonly features: string | null;
  /** null: the word has no lemma, so there is no meaning line. */
  readonly meaning: WordMeaning | null;
}

interface Row {
  readonly pos: string | null;
  readonly features: string | null;
  readonly root_id: number | null;
  readonly letters: string | null;
  readonly occurrences: number | null;
  readonly lemma_id: number | null;
  readonly lemma_text: string | null;
  readonly gloss: string | null;
  readonly status: string | null;
}

function meaningOf(row: Row, flavor: CardFlavor): WordMeaning | null {
  if (row.lemma_id === null || row.lemma_text === null) return null;
  const approved = row.status === 'onayli';
  // The pack of `public` has approved glosses only; the app refuses the others a second time (K-58 item 5).
  if (row.gloss === null || (!approved && flavor === 'public')) return { state: 'onay_bekliyor' };
  return { state: 'var', text: row.gloss, approved };
}

/** The word `q:S:A:i` in the pack under `schema`; null when the pack does not have it. */
export async function loadWordInfo(
  sql: SqlExecutor,
  schema: string,
  anchor: string,
  flavor: CardFlavor,
): Promise<WordInfo | null> {
  const s = checkedSchema(schema);
  const row = await sql.get<Row>(
    `SELECT m.pos, m.features, r.id AS root_id, r.letters, r.occurrences,
            l.id AS lemma_id, l.text AS lemma_text, g.anlam_kisa AS gloss, g.status
       FROM ${s}.word_morph m
       LEFT JOIN ${s}.lemma l ON l.id = m.lemma_id
       LEFT JOIN ${s}.root r ON r.id = COALESCE(l.root_id, m.root_id)
       LEFT JOIN ${s}.lemma_gloss g ON g.lemma_id = m.lemma_id
      WHERE m.anchor = ?`,
    [anchor],
  );
  if (row === null) return null;
  const { root_id, letters, occurrences, lemma_id, lemma_text } = row;
  return {
    root:
      root_id === null || letters === null || occurrences === null
        ? null
        : { id: root_id, letters, occurrences },
    lemma: lemma_id === null || lemma_text === null ? null : { id: lemma_id, text: lemma_text },
    pos: row.pos,
    features: row.features,
    meaning: meaningOf(row, flavor),
  };
}
