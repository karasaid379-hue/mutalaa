import { ayahIndex } from '@mutalaa/anchors';
import { describe, expect, it, test } from 'vitest';
import { readMeal, type MealFault, type MealRow } from '../src/index.js';

const at = (ayet: number) => ayahIndex(20, ayet);

function row(ayet: number, change: Partial<MealRow> = {}): MealRow {
  return {
    anchor: `meal:deneme:20:${ayet}`,
    text: `Deneme paragrafi ${ayet}`,
    attrs: '{}',
    approved: 0,
    ayah_first: at(ayet),
    ayah_last: at(ayet),
    ...change,
  };
}
const attrs = (value: object) => JSON.stringify(value);
const read = (ayet: number, ...rows: MealRow[]) =>
  readMeal('deneme', { sure: 20, ayet }, new Map(rows.map((item) => [item.anchor, item])));

const carrier = row(87, { ayah_last: at(89), attrs: attrs({ kapsam: 'q:20:87-89' }) });
const next = (ayet: number, change: Partial<MealRow> = {}) =>
  row(ayet, { text: '', attrs: attrs({ birlesik_ile: 'meal:deneme:20:87' }), ...change });

describe('readMeal', () => {
  it('normal, with the approval of the unit', () => {
    const expected = { state: 'normal', anchor: 'meal:deneme:20:5', text: 'Deneme paragrafi 5' };
    expect(read(5, row(5))).toEqual({ ...expected, approved: false });
    expect(read(5, row(5, { approved: 1, attrs: null }))).toEqual({ ...expected, approved: true });
  });

  it('gives a merged paragraph once, and a link in the other ayahs', () => {
    const rows = [carrier, next(88), next(89, { approved: 1 })];
    const results = [87, 88, 89].map((ayet) => read(ayet, ...rows));
    expect(results.filter((result) => 'text' in result)).toHaveLength(1);
    expect(results[0]).toEqual({
      state: 'birlesik',
      anchor: 'meal:deneme:20:87',
      text: 'Deneme paragrafi 87',
      approved: false,
      range: 'q:20:87-89',
    });
    const link = { anchor: 'meal:deneme:20:87', ayah: 'q:20:87', sure: 20, ayet: 87 };
    expect(results[1]).toEqual({
      state: 'birlesik_devam',
      anchor: 'meal:deneme:20:88',
      approved: false,
      carrier: link,
    });
    expect(results[2]).toMatchObject({ approved: true, carrier: link });
  });

  it('missing: no unit, or a carrier that is not in the pack', () => {
    expect(read(5)).toEqual({ state: 'eksik', anchor: 'meal:deneme:20:5', carrier: null });
    expect(read(88, next(88))).toEqual({
      state: 'eksik',
      anchor: 'meal:deneme:20:88',
      carrier: 'meal:deneme:20:87',
    });
  });

  const birlesik = (value: string) => attrs({ birlesik_ile: value });
  test.each<[string, MealFault, number, MealRow[]]>([
    ['attrs that is not JSON', 'oznitelik', 5, [row(5, { attrs: '{' })]],
    ['attrs that is a list', 'oznitelik', 5, [row(5, { attrs: '[]' })]],
    ['kapsam that is a number', 'oznitelik', 5, [row(5, { attrs: '{"kapsam":5}' })]],
    ['kapsam of one ayah', 'oznitelik', 5, [row(5, { attrs: attrs({ kapsam: 'q:20:5' }) })]],
    ['kapsam of others', 'oznitelik', 5, [row(5, { attrs: attrs({ kapsam: 'q:20:6-7' }) })]],
    ['kapsam wider than the row', 'aralik', 5, [row(5, { attrs: attrs({ kapsam: 'q:20:5-6' }) })]],
    ['a wide row without kapsam', 'aralik', 5, [row(5, { ayah_last: at(6) })]],
    ['the row of another ayah', 'aralik', 5, [row(5, { ayah_first: at(4) })]],
    ['an empty text', 'metin', 5, [row(5, { text: '' })]],
    ['a text next to a carrier', 'metin', 88, [carrier, next(88, { text: 'Deneme' })]],
    [
      'both attributes',
      'oznitelik',
      88,
      [
        carrier,
        next(88, { attrs: attrs({ kapsam: 'q:20:88-89', birlesik_ile: 'meal:deneme:20:87' }) }),
      ],
    ],
    ['a carrier behind it', 'oznitelik', 88, [next(88, { attrs: birlesik('meal:deneme:20:89') })]],
    [
      'itself as the carrier',
      'oznitelik',
      88,
      [next(88, { attrs: birlesik('meal:deneme:20:88') })],
    ],
    ['a carrier of another meal', 'oznitelik', 88, [next(88, { attrs: birlesik('meal:x:20:87') })]],
    ['a carrier that is an ayah', 'oznitelik', 88, [next(88, { attrs: birlesik('q:20:87') })]],
    ['a carrier that is not merged', 'tasiyan', 88, [row(87), next(88)]],
    ['a carrier that ends before it', 'tasiyan', 90, [carrier, next(90)]],
    [
      'a chain of carriers',
      'tasiyan',
      89,
      [carrier, next(88), next(89, { attrs: birlesik('meal:deneme:20:88') })],
    ],
  ])('damaged: %s', (_name, reason, ayet, rows) => {
    expect(read(ayet, ...rows)).toEqual({
      state: 'bozuk',
      anchor: `meal:deneme:20:${ayet}`,
      reason,
    });
  });
});
