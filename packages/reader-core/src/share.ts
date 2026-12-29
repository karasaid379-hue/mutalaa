// What "Kopyala" and "Paylaş" give (K-58 item 4): the texts, one per line, the readable address at the end, and for
// sharing one link per surah. The readable address is written by the app (surah names and language are there).
import { toRoute, type Anchor } from '@mutalaa/anchors';
import type { WordRange } from './selection.js';

/** The text of an ayah or of a meal paragraph, and the ayahs that it stands for. */
export interface CopyPart {
  readonly sure: number;
  readonly first: number;
  /** Differs from `first` for a meal paragraph that covers several ayahs. */
  readonly last: number;
  /** Quran only: the selected words of one ayah. */
  readonly words: WordRange | null;
  readonly text: string;
}

/** A stretch of one surah: what an address line and a link name. */
export interface AddressRange {
  readonly sure: number;
  readonly first: number;
  readonly last: number;
  /** Only when the stretch is a part of one ayah. */
  readonly words: WordRange | null;
}

/** One stretch per surah; `parts` are in reading order. */
export function addressRanges(parts: readonly CopyPart[]): AddressRange[] {
  const ranges: AddressRange[] = [];
  for (const { sure, first, last, words } of parts) {
    const previous = ranges.at(-1);
    if (previous?.sure === sure) {
      ranges[ranges.length - 1] = {
        sure,
        first: previous.first,
        last: Math.max(previous.last, last),
        words: null,
      };
    } else {
      ranges.push({ sure, first, last, words: first === last ? words : null });
    }
  }
  return ranges;
}

export function copyText(parts: readonly CopyPart[], address: string): string {
  return [...parts.map((part) => part.text), address].join('\n');
}

function anchorOf({ sure, first, last, words }: AddressRange): Anchor {
  if (first !== last) return { t: 'qa', sure, ilk: first, son: last };
  if (words === null) return { t: 'q', sure, ayet: first };
  const son = words.last > words.first ? { son: words.last } : {};
  return { t: 'q', sure, ayet: first, ilk: words.first, ...son };
}

/** Deep links of the stretches, in the scheme of the build. */
export function shareLinks(ranges: readonly AddressRange[], scheme: string): string[] {
  return ranges.map((range) => toRoute({ anchor: anchorOf(range) }, 'native', scheme));
}

/** The whole message of "Paylaş": the copied text and the links, in one string. */
export function shareMessage(parts: readonly CopyPart[], address: string, scheme: string): string {
  return [copyText(parts, address), ...shareLinks(addressRanges(parts), scheme)].join('\n');
}
