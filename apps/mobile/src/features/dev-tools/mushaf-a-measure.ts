// The numbers of the trial of Mushaf A (A26.1 items 5 and 8; İ-37). Pure: the screen gives the places that the phone
// measured, this module compares them with the HarfBuzz widths and writes the report. A report holds anchors, page and
// line numbers and lengths, never the text.
import { itemPositions, startsGroup, type DrawnRow } from '@mutalaa/reader-core';

import type { RowText } from '@/features/reader';

import { percentile } from './link-timing';
import type { AyahLine } from './mushaf-a-pages';
import { texts } from './texts';

const t = texts.mushafA;

/** The place of an item in dp. */
export interface Box {
  /** Left edge from the left end of the column, and width: whole pixels. */
  readonly x: number;
  readonly width: number;
  /** Width of the text, not rounded; 0 when it was not asked for. */
  readonly advance: number;
}

/** Largest differences of A26.1 item 5: in dp, and as a part of the column. */
export const MAX_WIDTH_DP = 0.75;
export const MAX_PART = 0.01;
/** Largest times of Mobil mimari 9, in ms. */
export const MAX_FIRST_MS = 500;
export const MAX_PAGE_MS = 100;
const EXAMPLES = 20;

export type CriterionName = 'genislik' | 'dogal' | 'yer' | 'sira';

export interface Criterion {
  /** Absolute differences in dp; `sira` has none. */
  readonly differences: number[];
  /** Items or rows that were looked at. */
  count: number;
  over: number;
  /** The largest difference and its place. */
  worst: { readonly place: string; readonly difference: number } | null;
  /** The first ones over the limit. */
  readonly examples: { readonly place: string; readonly difference: number }[];
}

export interface Measures {
  readonly column: number;
  readonly criteria: Readonly<Record<CriterionName, Criterion>>;
}

const criterion = (): Criterion => ({
  differences: [],
  count: 0,
  over: 0,
  worst: null,
  examples: [],
});

export const newMeasures = (column: number): Measures => ({
  column,
  criteria: { genislik: criterion(), dogal: criterion(), yer: criterion(), sira: criterion() },
});

/** The largest difference that is let through, in dp. */
export const limitOf = (name: CriterionName, column: number): number =>
  name === 'genislik' ? MAX_WIDTH_DP : name === 'sira' ? 0 : column * MAX_PART;

function add(measures: Measures, name: CriterionName, place: string, difference: number): void {
  const entry = measures.criteria[name];
  const size = Math.abs(difference);
  entry.count += 1;
  if (name !== 'sira') entry.differences.push(size);
  if (entry.worst === null || size > Math.abs(entry.worst.difference)) {
    entry.worst = { place, difference };
  }
  if (size <= limitOf(name, measures.column)) return;
  entry.over += 1;
  if (entry.examples.length < EXAMPLES) entry.examples.push({ place, difference });
}

/** Compares one row; `boxes` are those of its items, in reading order. */
export function addRow(
  measures: Measures,
  page: number,
  line: AyahLine,
  items: readonly RowText[],
  drawn: DrawnRow,
  boxes: readonly Box[],
): void {
  const row = `${page}/${line.line}`;
  if (items.length !== line.widths.length || boxes.length !== items.length) {
    throw new RangeError(`Satirin oge sayisi olcum verisine uymuyor: ${row}`);
  }
  const em = drawn.fontSize / 1000;
  const widths = line.widths.map((width) => width * em);
  const lefts = itemPositions(
    widths,
    items.map((_, i) => startsGroup(items, i)),
    drawn,
    measures.column,
  );
  let total = 0;
  boxes.forEach((box, i) => {
    const place = `${items[i]!.anchor} (${row})`;
    // Not the box: its rounding is up to two pixels for a word and adds up over the row.
    const wide = box.advance - widths[i]!;
    total += wide;
    add(measures, 'genislik', place, wide);
    // Both edges have to be where they are expected.
    const left = box.x - lefts[i]!;
    const right = left + box.width - widths[i]!;
    add(measures, 'yer', place, Math.abs(left) > Math.abs(right) ? left : right);
    // An item that does not stand left of the one before it: by how much.
    if (i > 0) add(measures, 'sira', place, Math.max(0, box.x - boxes[i - 1]!.x + Number.EPSILON));
  });
  // The normal spaces are the same on both sides, so only the items differ.
  add(measures, 'dogal', row, total);
}

/** Times of the pages in ms: until the text is there, and until the last item is laid out. */
export interface PageTimes {
  readonly text: number[];
  readonly page: number[];
}

export const newPageTimes = (): PageTimes => ({ text: [], page: [] });

const fill = (pattern: string, values: Readonly<Record<string, string | number>>) =>
  pattern.replace(/\{([a-z]+)\}/g, (_, name: string) => String(values[name]));

const dp = (value: number) => (Number.isFinite(value) ? value.toFixed(2).replace('.', ',') : '∞');
/** With its unit. A text that broke into two lines has no width. */
const signed = (value: number) =>
  Number.isFinite(value) ? `${value > 0 ? '+' : ''}${dp(value)} dp` : t.ikiSatir;
const verdict = (passed: boolean) => (passed ? t.gecti : t.kaldi);

export function measureReport({ criteria, column }: Measures): string[] {
  const names = Object.keys(criteria) as CriterionName[];
  const passed = names.every((name) => criteria[name].over === 0 && criteria[name].count > 0);
  return [
    `${t.sonuc}: ${verdict(passed)}`,
    ...names.flatMap((name) => {
      const { differences, count, over, worst, examples } = criteria[name];
      const values = {
        ad: t.olcut[name],
        sonuc: verdict(over === 0 && count > 0),
        sinir: dp(limitOf(name, column)),
        cok: worst === null ? '-' : signed(worst.difference),
        yer: worst?.place ?? '-',
        p: dp(percentile(differences, 0.95)),
        asan: over,
        sayi: count,
      };
      return [
        fill(name === 'sira' ? t.siraSatiri : t.olcutSatiri, values),
        ...examples.map(({ place, difference }) => `  ${place}: ${signed(difference)}`),
      ];
    }),
  ];
}

/** Mean, P95 (nearest rank) and largest of a list of times. */
export function timeLine(name: string, values: readonly number[]): string {
  const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  return fill(t.sureSatiri, {
    ad: name,
    ortalama: Math.round(mean),
    p: Math.round(percentile(values, 0.95)),
    cok: Math.round(percentile(values, 1)),
    sayi: values.length,
  });
}

/** `ends`: when each tour ended, to be found again in the list of the memory script. */
export function tourReport(tours: readonly PageTimes[], ends: readonly string[]): string[] {
  return tours.flatMap((times, i) => [
    fill(t.dolasimBitti, { no: i + 1, zaman: ends[i] ?? '-' }),
    timeLine(t.metinSuresi, times.text),
    `${timeLine(t.sayfaSuresi, times.page)} · ${verdict(percentile(times.page, 0.95) <= MAX_PAGE_MS)}`,
  ]);
}

export interface FirstPage {
  readonly font: number;
  readonly page: number;
}

export function firstPageReport({ font, page }: FirstPage): string {
  return fill(t.ilkSayfaSonucu, {
    font: Math.round(font),
    sayfa: Math.round(page),
    sonuc: verdict(page <= MAX_FIRST_MS),
  });
}

export interface ScreenFacts {
  readonly device: readonly (readonly [string, string])[];
  readonly language: string;
  readonly rtl: boolean;
  readonly density: number;
  readonly column: number;
  readonly fontSize: number;
  readonly core: string;
  readonly time: string;
}

/** What the numbers were measured on. */
export function factLines(facts: ScreenFacts): string[] {
  const { device, language, rtl, density, column, fontSize, core, time } = facts;
  return [
    ...device.map(([label, value]) => `${label}: ${value}`),
    `${t.dil}: ${language}${rtl ? ` (${t.sagdanSola})` : ''}`,
    `PixelRatio: ${density} (${fill(t.piksel, { dp: dp(1 / density) })})`,
    `${t.sutun}: ${dp(column)} dp · ${t.yazi}: ${dp(fontSize)} dp (${Math.round(fontSize * density)} px)`,
    `core: ${core}`,
    `${t.zaman}: ${time}`,
  ];
}
