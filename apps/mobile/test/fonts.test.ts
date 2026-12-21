// Tests for src/lib/fonts.ts (A21.4): weight and style to PostScript name, no fontWeight on a custom font.
// test/node/fonts.test.mjs checks the files and the expo-font list; this file checks the mapping logic.
import { describe, expect, it } from '@jest/globals';

import {
  FONT_NAMES,
  fontName,
  fontStyle,
  type FontFamily,
  type FontWeight,
} from '../src/lib/fonts';

describe('fonts.ts', () => {
  it('maps the Latin families, weight by weight', () => {
    expect(fontName('literata')).toBe('Literata-Regular');
    expect(fontName('literata', { italic: true })).toBe('Literata-Italic');
    expect(fontName('literata', { weight: 500 })).toBe('Literata-Medium');
    expect(fontName('literata', { weight: 600 })).toBe('Literata-SemiBold');
    expect(fontName('literata', { weight: 700 })).toBe('Literata-Bold');
    expect(fontName('literata', { weight: 700, italic: true })).toBe('Literata-BoldItalic');
  });

  it('uses the PostScript names of IBM Plex Sans, which differ from the source file names', () => {
    expect(fontName('plexSans')).toBe('IBMPlexSans');
    expect(fontName('plexSans', { weight: 500 })).toBe('IBMPlexSans-Medm');
    expect(fontName('plexSans', { weight: 600 })).toBe('IBMPlexSans-SmBld');
    expect(fontName('plexSans', { weight: 700 })).toBe('IBMPlexSans-Bold');
    expect(fontName('plexSans', { italic: true })).toBe('IBMPlexSans-Italic');
    expect(fontName('plexSans', { weight: 700, italic: true })).toBe('IBMPlexSans-BoldItalic');
  });

  it('maps the four weights of Noto Naskh Arabic and Scheherazade New', () => {
    expect(fontName('notoNaskhArabic')).toBe('NotoNaskhArabic-Regular');
    expect(fontName('notoNaskhArabic', { weight: 500 })).toBe('NotoNaskhArabic-Medium');
    expect(fontName('notoNaskhArabic', { weight: 600 })).toBe('NotoNaskhArabic-SemiBold');
    expect(fontName('notoNaskhArabic', { weight: 700 })).toBe('NotoNaskhArabic-Bold');
    expect(fontName('scheherazadeNew')).toBe('ScheherazadeNew-Regular');
    expect(fontName('scheherazadeNew', { weight: 500 })).toBe('ScheherazadeNew-Medium');
    expect(fontName('scheherazadeNew', { weight: 600 })).toBe('ScheherazadeNew-SemiBold');
    expect(fontName('scheherazadeNew', { weight: 700 })).toBe('ScheherazadeNew-Bold');
  });

  it('has a single weight of Amiri Quran and two of Amiri', () => {
    expect(fontName('amiriQuran')).toBe('AmiriQuran-Regular');
    expect(fontName('amiriQuran', { weight: 700 })).toBe('AmiriQuran-Regular');
    expect(fontName('amiri')).toBe('Amiri-Regular');
    expect(fontName('amiri', { weight: 700 })).toBe('Amiri-Bold');
  });

  it('falls back to the nearest weight, the lighter one on a tie', () => {
    expect(fontName('amiri', { weight: 500 })).toBe('Amiri-Regular');
    expect(fontName('amiri', { weight: 600 })).toBe('Amiri-Bold');
    // Latin italics exist at 400 and 700 only.
    expect(fontName('plexSans', { weight: 500, italic: true })).toBe('IBMPlexSans-Italic');
    expect(fontName('plexSans', { weight: 600, italic: true })).toBe('IBMPlexSans-BoldItalic');
  });

  it('falls back to the upright face where a family has no italic', () => {
    expect(fontName('notoNaskhArabic', { italic: true })).toBe('NotoNaskhArabic-Regular');
    expect(fontName('amiriQuran', { italic: true })).toBe('AmiriQuran-Regular');
    expect(fontName('scheherazadeNew', { weight: 700, italic: true })).toBe('ScheherazadeNew-Bold');
  });

  it('every name it returns is an embedded font', () => {
    const families: FontFamily[] = [
      'literata',
      'plexSans',
      'amiriQuran',
      'amiri',
      'notoNaskhArabic',
      'scheherazadeNew',
    ];
    const weights: FontWeight[] = [400, 500, 600, 700];
    for (const family of families) {
      for (const weight of weights) {
        for (const italic of [false, true]) {
          expect(FONT_NAMES).toContain(fontName(family, { weight, italic }));
        }
      }
    }
  });

  it('lists 23 distinct embedded font names', () => {
    expect(FONT_NAMES).toHaveLength(23);
    expect(new Set(FONT_NAMES).size).toBe(23);
  });

  it('a style carries only fontFamily: no fontWeight and no fontStyle', () => {
    const style = fontStyle('plexSans', { weight: 600 });
    expect(style).toEqual({ fontFamily: 'IBMPlexSans-SmBld' });
    expect(Object.keys(style)).toEqual(['fontFamily']);
  });
});
