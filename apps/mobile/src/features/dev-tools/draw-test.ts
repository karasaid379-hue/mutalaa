// The logic of the drawing test of İ-33 (A24.0; K-57 item 9): Android 15 and later clip the first letter of a
// right-to-left line. The screen draws every cell of the matrix; whether a letter is clipped is seen by a person.
import type { SqlExecutor } from '@mutalaa/reader-core';

import { textStyle } from '@/lib/ui';

export const ALIGNMENTS = ['right', 'justify', 'center'] as const;
export const OVERFLOWS = ['visible', 'hidden'] as const;
/** Factor of the default size of the Quran text. */
export const SCALES = [1, 2] as const;
export const SAMPLE_IDS = ['vasla', 'lamElif', 'medde'] as const;

export type Alignment = (typeof ALIGNMENTS)[number];
export type Overflow = (typeof OVERFLOWS)[number];
export type Scale = (typeof SCALES)[number];
export type SampleId = (typeof SAMPLE_IDS)[number];

/** Amiri Quran is always drawn; KFGQPC only when it was loaded (kfgqpc.ts). */
export const AMIRI_QURAN = textStyle('okuma-ar-kuran').fontFamily;

export interface Cell {
  id: string;
  font: string;
  sample: SampleId;
  align: Alignment;
  overflow: Overflow;
  scale: Scale;
}

/** Every combination, once. */
export function matrix(fonts: readonly string[]): Cell[] {
  return SCALES.flatMap((scale) =>
    fonts.flatMap((font) =>
      OVERFLOWS.flatMap((overflow) =>
        SAMPLE_IDS.flatMap((sample) =>
          ALIGNMENTS.map((align) => ({
            id: [font, sample, align, overflow, scale * 100].join('-'),
            font,
            sample,
            align,
            overflow,
            scale,
          })),
        ),
      ),
    ),
  );
}

/**
 * The cells that share one mid-line example. At 100 % the two values of `overflow` stand side by side, at 200 % a cell
 * needs the whole width; there the visible ones come first.
 */
export function groupsOf(cells: readonly Cell[], scale: Scale): Cell[][] {
  const own = cells.filter((cell) => cell.scale === scale);
  if (scale === 2) return own.map((cell) => [cell]);
  return own
    .filter(({ overflow }) => overflow === 'visible')
    .map((first) =>
      own.filter(
        ({ font, sample, align }) =>
          font === first.font && sample === first.sample && align === first.align,
      ),
    );
}

export interface QuranSize {
  fontSize: number;
  lineHeight: number;
  /** Room at both sides of the text box, at least 10 % of the font size (K-57 item 9). */
  sideRoom: number;
}

export function quranSize(scale: Scale): QuranSize {
  const { fontSize, lineHeight } = textStyle('okuma-ar-kuran');
  return {
    fontSize: fontSize * scale,
    lineHeight: lineHeight * scale,
    sideRoom: Math.ceil(fontSize * scale * 0.1),
  };
}

/** Lines of Quran text that a group is high: two lines of the box and the mid-line example. */
const GROUP_LINES = 3;
/** Room of a group for its captions, in dp. */
const GROUP_CAPTIONS = 72;

/** The groups that fit on one screen of `height` dp; at least one, so that no group is left out. */
export function paginate(groups: readonly Cell[][], scale: Scale, height: number): Cell[][][] {
  const groupHeight = GROUP_LINES * quranSize(scale).lineHeight + GROUP_CAPTIONS;
  const size = Math.max(1, Math.floor(height / groupHeight));
  return Array.from({ length: Math.ceil(groups.length / size) }, (_, page) =>
    groups.slice(page * size, (page + 1) * size),
  );
}

export interface Sample {
  /** The word stands at the start of the text, so at the start of its first line. */
  lineStart: string;
  /** The same word after another one, so in the middle of the line. */
  midLine: string;
  /** Anchor of the word; null: synthetic. */
  source: string | null;
}

export type Samples = Record<SampleId, Sample | null>;

/**
 * Letters in the order of the alphabet, behind an alef with madda (U+0622), which the Tanzil text does not hold. Not a
 * word and not a quotation.
 */
const ALPHABET = ['\u0622\u0628\u062a', '\u062b\u062c\u062d', '\u062e\u062f\u0630\u0631\u0632'];
const SYNTHETIC: Sample = {
  lineStart: [...ALPHABET, '\u0633\u0634\u0635\u0636', '\u0637\u0638\u0639\u063a'].join(' '),
  midLine: [ALPHABET[1], ALPHABET[0]].join(' '),
  source: null,
};

/** What the word starts with, in code points: alef wasla; lam, fatha, alef. */
export const WORD_STARTS = {
  vasla: '\u0671',
  lamElif: '\u0644\u064e\u0627',
} as const satisfies Partial<Record<SampleId, string>>;

/** Enough code points for two lines of a half-width box at 100 % and of a whole one at 200 %. */
const FRAGMENT = 32;

/**
 * The first word of the Quran that starts with ?1 and has a word before it and enough text behind it. Both texts are
 * cut out of unit.text at word borders, so what is drawn is the canonical text (SQLite counts code points, like
 * char_start and char_end). CROSS JOIN keeps this order of the tables, so the query ends at the first word it finds.
 */
const SAMPLE_QUERY = `
  SELECT w.anchor AS source,
    substr(u.text, w.char_start + 1,
      (SELECT min(n.char_end) FROM quran_word n
       WHERE n.ayah_index = w.ayah_index AND n.char_end >= w.char_start + ?2) - w.char_start) AS lineStart,
    substr(u.text, p.char_start + 1, w.char_end - p.char_start) AS midLine
  FROM quran_word w
  CROSS JOIN quran_word p ON p.ayah_index = w.ayah_index AND p.word = w.word - 1
  CROSS JOIN unit u ON u.kind = 'ayet' AND u.ayah_first = w.ayah_index
  WHERE substr(u.text, w.char_start + 1, length(?1)) = ?1
    AND EXISTS (SELECT 1 FROM quran_word n
      WHERE n.ayah_index = w.ayah_index AND n.char_end >= w.char_start + ?2)
  ORDER BY w.ayah_index, w.word
  LIMIT 1`;

/** Null for a word that the installed core does not hold: the synthetic placeholder has no Quran. */
export async function readSamples(sql: SqlExecutor): Promise<Samples> {
  const find = async (start: string) =>
    (await sql.get<Sample>(SAMPLE_QUERY, [start, FRAGMENT])) ?? null;
  return {
    vasla: await find(WORD_STARTS.vasla),
    lamElif: await find(WORD_STARTS.lamElif),
    medde: SYNTHETIC,
  };
}

export interface LineReport {
  /** The first code point of every line, "U+0671". */
  starts: string[];
  /** The lines put together are the text that was asked for, code point for code point. */
  same: boolean;
}

/** What onTextLayout measured. It says which letter starts a line, not how the letter was drawn. */
export function reportLines(expected: string, lines: readonly { text: string }[]): LineReport {
  return {
    starts: lines
      .map(({ text }) => text.codePointAt(0))
      .filter((code) => code !== undefined)
      .map((code) => `U+${code.toString(16).toUpperCase().padStart(4, '0')}`),
    same: lines.map(({ text }) => text).join('') === expected,
  };
}
