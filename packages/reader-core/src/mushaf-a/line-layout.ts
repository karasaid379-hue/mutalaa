// The rows of the printed mushaf in `core` (page_line, page_layout; K-59). The Publisher checks every word and mark of
// them before it releases a pack. Here only what decides whether Mushaf A can be shown is checked: a core without the
// tables, with one of them or with another layout stays a valid pack, and Mushaf A is closed.
import { PAGE_COUNT } from '../page-map.js';
import type { SqlExecutor } from '../sql.js';
import type { RowWords } from './row-items.js';

/** The layout that this app draws, and its font (shared/data/mushaf-a-duzen.json). */
export const LINE_LAYOUT = {
  layout: 'medine-1405',
  source: 'medine-604-duzen',
  source_commit: '421e9eaa991897ecd50d7abb79160651a45976d3',
  font_sha256: '3d9e680655a5412816abb4f75fc3df9bd8f42ab69c0af686a3478f2aa526ba37',
  font_wght: 400,
  text_rule: 'verbatim',
} as const;

/** Pages 1 and 2 have eight lines, the others fifteen. */
export const linesOnPage = (page: number): number => (page <= 2 ? 8 : 15);

export type LineLayoutFault =
  /** One of the two tables is missing. */
  | 'tek_tablo'
  /** page_layout does not have exactly one row. */
  | 'duzen_satiri'
  /** Another layout, source or font. */
  | 'duzen_kimligi'
  /** A page is missing, or its lines are not 1..15 (1..8 on pages 1 and 2). */
  | 'satir_sayisi';

export type LineLayoutState =
  | { readonly state: 'hazir' }
  | { readonly state: 'yok' }
  | { readonly state: 'bozuk'; readonly reason: LineLayoutFault };

const broken = (reason: LineLayoutFault) => ({ state: 'bozuk', reason }) as const;

/** Whether the `core` pack holds the lines that Mushaf A needs. */
export async function checkLineLayout(sql: SqlExecutor): Promise<LineLayoutState> {
  const tables = await sql.all<{ name: string }>(
    "SELECT name FROM main.sqlite_schema WHERE type = 'table' AND name IN ('page_line', 'page_layout')",
  );
  if (tables.length === 0) return { state: 'yok' };
  if (tables.length === 1) return broken('tek_tablo');

  const layouts = await sql.all<Record<keyof typeof LINE_LAYOUT, string | number>>(
    'SELECT layout, source, source_commit, font_sha256, font_wght, text_rule FROM page_layout',
  );
  const [layout] = layouts;
  if (layout === undefined || layouts.length > 1) return broken('duzen_satiri');
  const keys = Object.keys(LINE_LAYOUT) as (keyof typeof LINE_LAYOUT)[];
  if (keys.some((key) => layout[key] !== LINE_LAYOUT[key])) return broken('duzen_kimligi');

  const pages = await sql.all<{ page: number; lines: number; first: number; last: number }>(
    `SELECT page, COUNT(*) AS lines, MIN(line) AS first, MAX(line) AS last
       FROM page_line GROUP BY page ORDER BY page`,
  );
  const complete =
    pages.length === PAGE_COUNT &&
    // The key makes the numbers of a page unique, so the ends and the count leave no gap.
    pages.every(({ page, lines, first, last }, index) => {
      const wanted = linesOnPage(index + 1);
      return page === index + 1 && lines === wanted && first === 1 && last === wanted;
    });
  return complete ? { state: 'hazir' } : broken('satir_sayisi');
}

export interface AyahLine {
  readonly kind: 'ayet';
  readonly line: number;
  readonly words: RowWords;
  readonly centered: boolean;
  /** Natural width in thousandths of an em. */
  readonly widthMilli: number;
}

export interface HeadLine {
  readonly kind: 'sure_adi' | 'besmele';
  readonly line: number;
  readonly sure: number;
}

export type PageLine = AyahLine | HeadLine;

interface LineRow {
  readonly line: number;
  readonly kind: PageLine['kind'];
  readonly sure: number | null;
  readonly first_word: string | null;
  readonly last_word: string | null;
  readonly start_mark_ayah: string | null;
  readonly centered: number;
  readonly width_milli: number | null;
}

/** The lines of a page from the top. Throws RangeError when the page is not there. */
export async function loadPageLines(sql: SqlExecutor, page: number): Promise<PageLine[]> {
  const [rows, after] = await Promise.all([
    sql.all<LineRow>(
      `SELECT line, kind, sure, first_word, last_word, start_mark_ayah, centered, width_milli
         FROM page_line WHERE page = ? ORDER BY line`,
      [page],
    ),
    // The mark of the last ayah of this page can stand at the start of the next ayah line.
    sql.get<{ start_mark_ayah: string | null }>(
      `SELECT start_mark_ayah FROM page_line
        WHERE page > ? AND kind = 'ayet' ORDER BY page, line LIMIT 1`,
      [page],
    ),
  ]);
  if (rows.length === 0) throw new RangeError(`Satir duzeninde sayfa yok: ${page}`);

  let nextStartMark = after?.start_mark_ayah ?? null;
  const lines: PageLine[] = [];
  for (const row of [...rows].reverse()) {
    const { line, kind } = row;
    if (kind !== 'ayet') {
      lines.push({ kind, line, sure: row.sure! });
      continue;
    }
    const startMark = row.start_mark_ayah;
    lines.push({
      kind,
      line,
      words: { firstWord: row.first_word!, lastWord: row.last_word!, startMark, nextStartMark },
      centered: row.centered === 1,
      widthMilli: row.width_milli!,
    });
    nextStartMark = startMark;
  }
  return lines.reverse();
}
