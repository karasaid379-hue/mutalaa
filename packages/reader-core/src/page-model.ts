// The page of Mod C as blocks (K-57 items 1-3; Mobil mimari 7.3). Pure and independent of the platform: it takes the
// cut ayahs of one page and the markers of the same range and says what stands below what.
//
// The drawn text of a flow block is the plain join of its parts. A `metin` part is a range of unit.text, byte for
// byte; a `sus` part is made by the app (the end of an ayah and the space behind it) and is never part of the canonical
// text. So a character of a drawn line can be traced back to a code point of an ayah.
import { ayahCount } from '@mutalaa/anchors';
import type { QuranMarker } from './queries.js';
import type { DrawPiece, SegmentedAyah } from './segment.js';

/** A range of the canonical text of one ayah. */
export interface TextPart {
  readonly kind: 'metin';
  readonly text: string;
  /** Anchor of the ayah. */
  readonly ayah: string;
  /** Code points in unit.text, [start, end). */
  readonly start: number;
  readonly end: number;
  /** Anchor of the word; null for the besmele and for the spaces and signs between words. */
  readonly word: string | null;
}

/** Number sign behind the last word of an ayah. */
export interface AyahEndPart {
  readonly kind: 'sus';
  readonly role: 'ayet-sonu';
  readonly text: string;
  readonly ayah: string;
  readonly ayet: number;
  /** The ayah is one of the prostration ayahs. */
  readonly secde: boolean;
}

/** The space behind the end of an ayah. */
export interface GapPart {
  readonly kind: 'sus';
  readonly role: 'ayrac';
  readonly text: string;
  readonly ayah: string;
}

export type FlowPart = TextPart | AyahEndPart | GapPart;

export type PageBlock =
  | {
      readonly kind: 'sure-basi';
      readonly key: string;
      readonly sure: number;
      readonly ayahCount: number;
    }
  /** `text` is drawn on its own line; `space` is the canonical space behind it, which is not drawn. */
  | {
      readonly kind: 'besmele';
      readonly key: string;
      readonly text: TextPart;
      readonly space: TextPart;
    }
  | { readonly kind: 'cuz'; readonly key: string; readonly no: number }
  /** A paragraph; an ayah is never split between two of them. */
  | { readonly kind: 'akis'; readonly key: string; readonly parts: readonly FlowPart[] }
  | { readonly kind: 'secde'; readonly key: string; readonly ayah: string };

const ARABIC_INDIC_ZERO = 0x0660;

/**
 * The end of an ayah: `mark` is a no-break space, U+06DD and the number in Arabic-Indic digits, so that the sign
 * stays on the line of the last word; `space` follows it.
 */
export function ayahEnd(ayet: number): { readonly mark: string; readonly space: string } {
  if (!Number.isInteger(ayet) || ayet < 1) throw new RangeError('ayet out of range');
  const digits = Array.from(String(ayet), (digit) =>
    String.fromCharCode(ARABIC_INDIC_ZERO + Number(digit)),
  ).join('');
  return { mark: `\u00A0\u06DD${digits}`, space: ' ' };
}

/** The space before a pause sign (U+06D6–U+06DC) or the prostration sign (U+06E9): a line must not break there. */
const BEFORE_TRAILING_SIGN = / (?=[\u06D6-\u06DC\u06E9])/g;

/**
 * What a part draws. These signs are written after a space, where a line could break and leave the sign alone at the
 * start of the next one; they are drawn after a no-break space (K-57 item 1). Both spaces are one code unit, so every
 * offset of the part holds for the drawn text. The part itself stays the canonical text.
 */
export function drawnText(part: FlowPart): string {
  return bindSigns(part.text);
}

/** A Quran text as it is drawn outside a page: the same length, so that offsets hold. */
export function bindSigns(text: string): string {
  return text.replace(BEFORE_TRAILING_SIGN, '\u00A0');
}

function textPart(ayah: string, piece: DrawPiece): TextPart {
  return {
    kind: 'metin',
    text: piece.text,
    ayah,
    start: piece.start,
    end: piece.end,
    word: piece.kind === 'kelime' ? piece.anchor : null,
  };
}

/**
 * The blocks of the ayahs of one page, in reading order. `ayahs` are consecutive; `markers` are those of their range
 * (`loadMarkers`). A paragraph ends before the first ayah of a juz or of a surah and after a prostration ayah.
 */
export function buildPageBlocks(
  ayahs: readonly SegmentedAyah[],
  markers: readonly QuranMarker[],
): readonly PageBlock[] {
  const juz = new Map<string, number>();
  const secde = new Set<string>();
  for (const marker of markers) {
    if (marker.kind === 'cuz') juz.set(marker.anchor, marker.no);
    else if (marker.kind === 'secde') secde.add(marker.anchor);
  }

  const blocks: PageBlock[] = [];
  let parts: FlowPart[] = [];
  const endParagraph = () => {
    const [first] = parts;
    if (first === undefined) return;
    blocks.push({ kind: 'akis', key: `akis-${first.ayah}`, parts });
    parts = [];
  };

  for (const { address, besmele, pieces, body } of ayahs) {
    const { anchor, sure, ayet } = address;
    const no = juz.get(anchor);
    if (no !== undefined) {
      endParagraph();
      blocks.push({ kind: 'cuz', key: `cuz-${no}`, no });
    }
    if (ayet === 1) {
      endParagraph();
      blocks.push({
        kind: 'sure-basi',
        key: `sure-basi-${sure}`,
        sure,
        ayahCount: ayahCount(sure),
      });
    }
    // segmentAyah puts the besmele and its space in front of the body.
    const space = pieces[1];
    if (besmele !== null && space !== undefined) {
      blocks.push({
        kind: 'besmele',
        key: `besmele-${anchor}`,
        text: textPart(anchor, besmele),
        space: textPart(anchor, space),
      });
    }

    for (const piece of body) parts.push(textPart(anchor, piece));
    const { mark, space: gap } = ayahEnd(ayet);
    const prostration = secde.has(anchor);
    parts.push(
      { kind: 'sus', role: 'ayet-sonu', text: mark, ayah: anchor, ayet, secde: prostration },
      { kind: 'sus', role: 'ayrac', text: gap, ayah: anchor },
    );
    if (prostration) {
      endParagraph();
      blocks.push({ kind: 'secde', key: `secde-${anchor}`, ayah: anchor });
    }
  }
  endParagraph();
  return blocks;
}
