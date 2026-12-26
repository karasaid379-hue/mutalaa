// What a page is called (A24.3). Names are synthetic.
import { describe, expect, it } from '@jest/globals';

import {
  ayahRef,
  mealRef,
  pageAnnouncement,
  surahTitle,
  type Surahs,
} from '../src/features/reader/components/page-label';

const names: Surahs = new Map(
  [
    [2, 'Deneme B'],
    [3, 'Deneme C'],
  ].map(([no, name]) => [
    Number(no),
    { no: Number(no), name: String(name), name_ar: '', ayah_count: 1 },
  ]),
);
const none: Surahs = new Map();

describe('pageAnnouncement', () => {
  it('names the page, the surah and the first and last ayah', () => {
    expect(pageAnnouncement(42, { sure: 2, ayet: 253 }, { sure: 2, ayet: 256 }, names)).toBe(
      'Sayfa 42, Deneme B 253–256',
    );
  });

  it('gives one number for one ayah', () => {
    expect(pageAnnouncement(48, { sure: 2, ayet: 282 }, { sure: 2, ayet: 282 }, names)).toBe(
      'Sayfa 48, Deneme B 282',
    );
  });

  it('names both surahs of a page that holds the end of one and the start of the next', () => {
    expect(pageAnnouncement(49, { sure: 2, ayet: 283 }, { sure: 3, ayet: 4 }, names)).toBe(
      'Sayfa 49, Deneme B 283 – Deneme C 4',
    );
  });

  it('calls a surah by its number while the pack has no names', () => {
    expect(pageAnnouncement(42, { sure: 2, ayet: 253 }, { sure: 2, ayet: 256 }, none)).toBe(
      'Sayfa 42, 2. sûre 253–256',
    );
    expect(pageAnnouncement(604, { sure: 112, ayet: 1 }, { sure: 114, ayet: 6 }, none)).toBe(
      'Sayfa 604, 112. sûre 1 – 114. sûre 6',
    );
  });
});

describe('surahTitle', () => {
  it('adds "Sûresi" to a name and not to a number', () => {
    expect(surahTitle(2, names)).toBe('Deneme B Sûresi');
    expect(surahTitle(2, none)).toBe('2. sûre');
  });
});

describe('mealRef', () => {
  const ayah = { sure: 2, ayet: 5 };
  const text = { anchor: 'meal:elmalili:2:5', text: 'Deneme', approved: false };

  it('is the short form of the ayah', () => {
    expect(ayahRef(ayah)).toBe('2:5');
    expect(mealRef(ayah, { ...text, state: 'normal' })).toBe('2:5');
  });

  it('names the ayahs that share a paragraph', () => {
    expect(mealRef(ayah, { ...text, state: 'birlesik', range: 'q:2:5-6' })).toBe('2:5\u20136');
  });
});
