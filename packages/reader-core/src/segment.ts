// Text integrity of the Quran view (K-57 items 1-2; Capa semasi 8).
//
// Three separate models: the canonical text (unit.text, read only), the address (anchor) and the pieces that are
// drawn. The pieces are ranges of the canonical text: they cover it completely, in order, without overlap, and none of
// them starts with a combining mark. Nothing here joins words, searches in the text or normalises it. When a rule does
// not hold, TextIntegrityError is thrown and the page is not drawn.
import {
  ayahAt,
  ayahIndex,
  createOffsetMap,
  format,
  tryParse,
  type OffsetMap,
} from '@mutalaa/anchors';

export type TextFault =
  /** The anchor is not an ayah anchor. */
  | 'capa'
  /** The range has an ayah without a text row, or a row that does not belong to it. */
  | 'ayet_eksik'
  | 'kelime_yok'
  /** Word numbers are not 1, 2, 3 … or an anchor belongs to another word. */
  | 'kelime_sirasi'
  /** A word range is outside the text, empty, or overlaps the word before it. */
  | 'aralik'
  /** The slice of the text is not equal to text_uthmani. */
  | 'dilim'
  /** Between two words there is something else than spaces and signs: a word without a number. */
  | 'bosluk'
  | 'besmele'
  | 'isaret_basi'
  | 'birlesim';

/** The message names the ayah and the rule, never the text. */
export class TextIntegrityError extends Error {
  override readonly name = 'TextIntegrityError';
  readonly anchor: string;
  readonly reason: TextFault;

  constructor(anchor: string, reason: TextFault) {
    super(`Metin butunlugu bozuk: ${anchor} (${reason})`);
    this.anchor = anchor;
    this.reason = reason;
  }
}

/** Row of `unit`. */
export interface AyahText {
  readonly anchor: string;
  readonly text: string;
}

/** Row of `quran_word`; char_start and char_end are code points, [start, end). */
export interface WordSlice {
  readonly anchor: string;
  readonly word: number;
  readonly char_start: number;
  readonly char_end: number;
  readonly text_uthmani: string;
}

export interface AyahAddress {
  readonly anchor: string;
  readonly sure: number;
  readonly ayet: number;
  /** Global order, 1..6236. */
  readonly index: number;
}

/** unit.text byte for byte, with its offset conversions. */
export interface CanonicalText {
  readonly text: string;
  readonly offsets: OffsetMap;
}

interface PieceRange {
  readonly text: string;
  /** Code points in the canonical text, [start, end). */
  readonly start: number;
  readonly end: number;
}

export interface WordPiece extends PieceRange {
  readonly kind: 'kelime';
  readonly word: number;
  readonly anchor: string;
}

/** `ara`: spaces and pause signs between words, or the signs after the last word (U+06E9 among them). */
export interface OtherPiece extends PieceRange {
  readonly kind: 'besmele' | 'besmele_ara' | 'ara';
}

export type DrawPiece = WordPiece | OtherPiece;

export interface SegmentedAyah {
  readonly address: AyahAddress;
  readonly canonical: CanonicalText;
  /** The whole text. */
  readonly pieces: readonly DrawPiece[];
  /** Drawn on its own line, without an ayah number; null in every ayah but the first one of 112 surahs. */
  readonly besmele: DrawPiece | null;
  /** `pieces` without the besmele and the space after it: the flow of the ayah. */
  readonly body: readonly DrawPiece[];
}

const BESMELE_WORDS = 4;
/** Surahs whose first ayah has no besmele in front: it is the ayah itself (1), or there is none (9). */
const WITHOUT_BESMELE: ReadonlySet<number> = new Set([1, 9]);
const LEADING_MARK = /^\p{M}/u;

/** unit.text of this ayah starts with the unnumbered besmele, which is not a part of the ayah. */
export const opensWithBesmele = (sure: number, ayet: number): boolean =>
  ayet === 1 && !WITHOUT_BESMELE.has(sure);
/** K-43 item 1: signs are U+06D6–U+06ED tokens, separated by spaces. */
const BETWEEN_WORDS = /^ (?:[ \u06D6-\u06ED]* )?$/;
const AFTER_WORDS = /^(?: [ \u06D6-\u06ED]*)?$/;

export function ayahAddress(anchor: string): AyahAddress {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q' || ref.ilk !== undefined) throw new TextIntegrityError(anchor, 'capa');
  const { sure, ayet } = ref;
  return Object.freeze({ anchor, sure, ayet, index: ayahIndex(sure, ayet) });
}

/** The ayah at a place of the global order, 1..6236. */
export function ayahByIndex(index: number): AyahAddress {
  const { sure, ayet } = ayahAt(index);
  return Object.freeze({ anchor: format({ anchor: { t: 'q', sure, ayet } }), sure, ayet, index });
}

function wordAnchor({ sure, ayet }: AyahAddress, word: number): string {
  return format({ anchor: { t: 'q', sure, ayet, ilk: word } });
}

/** `words` are all the words of the ayah, in order. */
export function segmentAyah(ayah: AyahText, words: readonly WordSlice[]): SegmentedAyah {
  const address = ayahAddress(ayah.anchor);
  const offsets = createOffsetMap(ayah.text);
  const fail = (reason: TextFault) => new TextIntegrityError(ayah.anchor, reason);
  const range = (start: number, end: number): PieceRange => {
    try {
      return { text: offsets.slice(start, end), start, end };
    } catch (error) {
      throw error instanceof RangeError ? fail('aralik') : error;
    }
  };

  const [first] = words;
  if (first === undefined) throw fail('kelime_yok');
  words.forEach((row, i) => {
    if (row.word !== i + 1 || row.anchor !== wordAnchor(address, i + 1))
      throw fail('kelime_sirasi');
  });
  const pieces: DrawPiece[] = [];

  // The besmele is everything before the first numbered word; it is not looked up in the text.
  const bodyStart = first.char_start;
  if (opensWithBesmele(address.sure, address.ayet)) {
    if (bodyStart < 1) throw fail('besmele');
    const besmele = range(0, bodyStart - 1);
    const space = range(bodyStart - 1, bodyStart);
    const tokens = besmele.text.split(' ');
    if (space.text !== ' ' || tokens.length !== BESMELE_WORDS || tokens.includes('')) {
      throw fail('besmele');
    }
    pieces.push({ kind: 'besmele', ...besmele }, { kind: 'besmele_ara', ...space });
  } else if (bodyStart !== 0) {
    throw fail('bosluk');
  }
  const prefix = pieces.length;

  let position = bodyStart;
  words.forEach((row, i) => {
    if (i > 0) {
      const between = range(position, row.char_start);
      if (!BETWEEN_WORDS.test(between.text)) throw fail('bosluk');
      pieces.push({ kind: 'ara', ...between });
    }
    const slice = range(row.char_start, row.char_end);
    if (slice.text !== row.text_uthmani) throw fail('dilim');
    pieces.push({ kind: 'kelime', word: row.word, anchor: row.anchor, ...slice });
    position = row.char_end;
  });
  const after = range(position, offsets.length);
  if (!AFTER_WORDS.test(after.text)) throw fail('bosluk');
  if (after.text !== '') pieces.push({ kind: 'ara', ...after });

  // The rules of the module comment, on the result itself.
  let end = 0;
  let joined = '';
  for (const piece of pieces) {
    if (piece.start !== end || piece.end <= piece.start) throw fail('aralik');
    if (LEADING_MARK.test(piece.text)) throw fail('isaret_basi');
    end = piece.end;
    joined += piece.text;
  }
  if (joined !== ayah.text) throw fail('birlesim');

  return Object.freeze({
    address,
    canonical: Object.freeze({ text: ayah.text, offsets }),
    pieces: Object.freeze(pieces),
    besmele: prefix > 0 ? (pieces[0] ?? null) : null,
    body: Object.freeze(pieces.slice(prefix)),
  });
}
