import { fromRoute, format } from '@mutalaa/anchors';
import { describe, expect, it } from 'vitest';
import { addressRanges, copyText, shareLinks, shareMessage, type CopyPart } from '../src/index.js';

const part = (
  sure: number,
  first: number,
  words: CopyPart['words'] = null,
  last = first,
  text = `Deneme ${sure}:${first}`,
): CopyPart => ({ sure, first, last, words, text });

const links = (parts: CopyPart[]) => shareLinks(addressRanges(parts), 'mutalaa-dev');
const targets = (parts: CopyPart[]) => links(parts).map((link) => format(fromRoute(link)!));

describe('copy and share', () => {
  it('puts one text per line and the address at the end', () => {
    expect(copyText([part(2, 255), part(2, 256)], 'Deneme 255-256')).toBe(
      'Deneme 2:255\nDeneme 2:256\nDeneme 255-256',
    );
  });

  it('links a word, a range of words and an ayah', () => {
    expect(links([part(2, 255, { first: 3, last: 3 })])).toEqual(['mutalaa-dev://q/2/255/3']);
    expect(links([part(2, 255, { first: 3, last: 7 })])).toEqual(['mutalaa-dev://q/2/255/3-7']);
    expect(links([part(2, 255)])).toEqual(['mutalaa-dev://q/2/255']);
  });

  it('gives one link per surah and drops the words of several ayahs', () => {
    const parts = [
      part(2, 285, { first: 2, last: 5 }),
      part(2, 286),
      part(3, 1, { first: 1, last: 2 }),
    ];
    expect(targets(parts)).toEqual(['q:2:285-286', 'q:3:1:1-2']);
    expect(addressRanges(parts)).toEqual([
      { sure: 2, first: 285, last: 286, words: null },
      { sure: 3, first: 1, last: 1, words: { first: 1, last: 2 } },
    ]);
  });

  it('links all the ayahs of a merged translation', () => {
    expect(links([part(20, 87, null, 88)])).toEqual(['mutalaa-dev://q/20/87-88']);
  });

  it('keeps every link readable by the app', () => {
    for (const link of links([part(2, 285), part(2, 286), part(114, 6, { first: 1, last: 1 })])) {
      expect(fromRoute(link)).not.toBeNull();
    }
  });

  it('sends the text, the address and the links as one message', () => {
    expect(shareMessage([part(2, 255)], 'Deneme 255', 'mutalaa')).toBe(
      'Deneme 2:255\nDeneme 255\nmutalaa://q/2/255',
    );
  });
});
