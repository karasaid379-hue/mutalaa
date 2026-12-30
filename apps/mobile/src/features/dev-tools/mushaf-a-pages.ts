// The rows of the 604 pages for the trial of Mushaf A (A26.1). They come from mushaf-a-olcum.json, which the pipeline
// writes (mutalaa_pipeline.mushaf_a.olcum_verisi) and which holds anchors and widths only; the text comes from `core`.
// A26.2 brings the rows into `core` (page_line).
import { ayahIndex, tryParse } from '@mutalaa/anchors';
import {
  drawnMark,
  drawnWords,
  loadAyahs,
  loadSurah,
  rowItems,
  type DrawnWord,
  type RowWords,
  type SqlExecutor,
} from '@mutalaa/reader-core';

import type { RowText } from '@/features/reader';

/** Page, line, ayah of the mark at the start or '', first word, last word, centered, width, widths of the items. */
export type LayoutRow = readonly [
  number,
  number,
  string,
  string,
  string,
  number,
  number,
  readonly number[],
];

export interface AyahLine {
  readonly kind: 'ayet';
  readonly line: number;
  readonly words: RowWords;
  readonly centered: boolean;
  /** HarfBuzz widths in thousandths of an em: of the row with normal spaces, and of every item. */
  readonly widthMilli: number;
  readonly widths: readonly number[];
}

export interface HeadLine {
  readonly kind: 'sure_adi' | 'besmele';
  readonly line: number;
  readonly sure: number;
}

export type PageLine = AyahLine | HeadLine;

const PAGES = 604;
const linesOf = (page: number) => (page <= 2 ? 8 : 15);
/** The besmele of surah 1 is an ayah, surah 9 has none. */
const WITHOUT_BESMELE = [1, 9];
const SURAHS = 114;

function* heads(): Generator<Omit<HeadLine, 'line'>> {
  for (let sure = 1; sure <= SURAHS; sure++) {
    yield { kind: 'sure_adi', sure };
    if (!WITHOUT_BESMELE.includes(sure)) yield { kind: 'besmele', sure };
  }
}

/** The lines of every page, page 1 first. A line that the data leaves out is the next surah head or besmele. */
export function readPages(rows: readonly LayoutRow[]): PageLine[][] {
  const head = heads();
  let at = 0;
  const pages = Array.from({ length: PAGES }, (_, index) =>
    Array.from({ length: linesOf(index + 1) }, (__, position): PageLine => {
      const line = position + 1;
      const row = rows[at];
      if (row?.[0] === index + 1 && row[1] === line) {
        at += 1;
        const [, , startMark, firstWord, lastWord, centered, widthMilli, widths] = row;
        const nextStartMark = rows[at]?.[2] || null;
        return {
          kind: 'ayet',
          line,
          words: { firstWord, lastWord, startMark: startMark || null, nextStartMark },
          centered: centered === 1,
          widthMilli,
          widths,
        };
      }
      const next = head.next();
      if (next.done) throw new RangeError(`Satir eksik: sayfa ${index + 1} satir ${line}`);
      return { ...next.value, line };
    }),
  );
  if (at !== rows.length || !head.next().done)
    throw new RangeError('Satir duzeni eksik ya da fazla');
  return pages;
}

let pages: PageLine[][] | null = null;

/** Read when it is first asked for: the data is large, and most starts of the app never need it. */
export function mushafPages(): readonly (readonly PageLine[])[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  pages ??= readPages((require('./mushaf-a-olcum.json') as { satirlar: LayoutRow[] }).satirlar);
  return pages;
}

/** Anchors of the words whose drawing is to be looked at: a row is an anchor, or starts with one. */
export function formAnchors(): string[] {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rows = require('./mushaf-a-ayrisma.json') as (string | readonly [string, ...unknown[]])[];
  return rows.map((row) => (typeof row === 'string' ? row : row[0]));
}

export type DrawnLine =
  | (AyahLine & { readonly items: readonly RowText[] })
  /** `text` null: the pack has no name for the surah. */
  | (HeadLine & { readonly text: string | null });

function indexOf(anchor: string): number {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q') throw new RangeError(`Kur'an capasi degil: ${anchor}`);
  return ayahIndex(ref.sure, ref.ayet);
}

const markOf = (ayah: string) => drawnMark(Number(ayah.slice(ayah.lastIndexOf(':') + 1)));

/** The lines of a page with the text of `core`. */
export async function loadLines(
  sql: SqlExecutor,
  lines: readonly PageLine[],
): Promise<DrawnLine[]> {
  const wanted = lines.flatMap((line) => {
    if (line.kind === 'ayet') return [indexOf(line.words.firstWord), indexOf(line.words.lastWord)];
    return line.kind === 'besmele' ? [ayahIndex(line.sure, 1)] : [];
  });
  const first = Math.min(...wanted);
  const ayahs = await loadAyahs(sql, { first, last: Math.max(...wanted) });
  const words = ayahs.map(drawnWords);
  const texts = new Map(words.flat().map(({ anchor, text }) => [anchor, text]));
  return Promise.all(
    lines.map(async (line): Promise<DrawnLine> => {
      if (line.kind === 'ayet') {
        const items = rowItems(line.words, (index) => words[index - first]?.length ?? 0);
        return {
          ...line,
          items: items.map((item) => ({
            ...item,
            text: item.kind === 'isaret' ? markOf(item.anchor) : texts.get(item.anchor)!,
          })),
        };
      }
      if (line.kind === 'besmele') {
        return { ...line, text: ayahs[ayahIndex(line.sure, 1) - first]?.besmele?.text ?? null };
      }
      return { ...line, text: (await loadSurah(sql, line.sure))?.name_ar || null };
    }),
  );
}

/** What Mushaf A draws for the anchor of a word, or of an ayah: its end mark. */
export async function loadForm(sql: SqlExecutor, anchor: string): Promise<DrawnWord> {
  const index = indexOf(anchor);
  const [ayah] = await loadAyahs(sql, { first: index, last: index });
  if (ayah?.address.anchor === anchor) return { anchor, text: markOf(anchor) };
  const word = ayah && drawnWords(ayah).find((each) => each.anchor === anchor);
  if (word === undefined) throw new RangeError(`Kelime yok: ${anchor}`);
  return word;
}
