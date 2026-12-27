// An address as it is typed or as a route carries it (A24.6): the field of the index and the parameters of the tafsir
// screen. Only ASCII digits are read and nothing depends on a locale; the anchor grammar decides whether there is such
// an ayah, its number of ayahs included.
import { tryParse } from '@mutalaa/anchors';
import { isPageNumber } from './page-map.js';

const NUMBER = /^[0-9]+$/;
const TYPED_AYAH = /^\s*([0-9]+)\s*:\s*([0-9]+)\s*$/;
const TYPED_PAGE = /^\s*([1-9][0-9]{0,2})\s*$/;

/** The anchor `q:2:255` of the two numbers; null when they are not numbers or there is no such ayah. */
export function ayahFromNumbers(sure: string, ayet: string): string | null {
  if (!NUMBER.test(sure) || !NUMBER.test(ayet)) return null;
  const anchor = `q:${sure}:${ayet}`;
  return tryParse(anchor) === null ? null : anchor;
}

/** The anchor of a typed "2:255"; spaces around the numbers are let go. */
export function ayahFromInput(input: string): string | null {
  const [, sure, ayet] = TYPED_AYAH.exec(input) ?? [];
  return sure === undefined || ayet === undefined ? null : ayahFromNumbers(sure, ayet);
}

/** A typed number of a mushaf page, 1 to 604; null for anything else. */
export function pageFromInput(input: string): number | null {
  const page = Number(TYPED_PAGE.exec(input)?.[1]);
  return isPageNumber(page) ? page : null;
}
