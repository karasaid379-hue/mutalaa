// The numbers of the trial of Mushaf A (A26.1): the rows of the data, the comparison and the report. No Quran text.
import { describe, expect, it, jest } from '@jest/globals';
import { itemPositions, pageSize, startsGroup, type DrawnRow } from '@mutalaa/reader-core';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Only the type of a row comes from the reader here.
jest.mock('../src/features/reader', () => ({}));

import {
  addRow,
  factLines,
  firstPageReport,
  limitOf,
  measureReport,
  newMeasures,
  timeLine,
  tourReport,
  type Box,
} from '../src/features/dev-tools/mushaf-a-measure';
import {
  formAnchors,
  loadForm,
  loadLines,
  mushafPages,
  readPages,
  type AyahLine,
  type LayoutRow,
} from '../src/features/dev-tools/mushaf-a-pages';
import { BESMELE, SURAH_NAME_AR, syntheticCore } from './support/quran-core';

const root = join(__dirname, '..');
const data = JSON.parse(
  readFileSync(join(root, 'src/features/dev-tools/mushaf-a-olcum.json'), 'utf8'),
) as { font: string; satirlar: LayoutRow[] };

describe('the rows of the 604 pages', () => {
  const pages = mushafPages();

  it('were measured with the font of the app', () => {
    const font = readFileSync(join(root, 'assets/fonts/loaded/DigitalKhattOldMadina-VF.ttf'));
    expect(data.font).toBe(createHash('sha256').update(font).digest('hex'));
  });

  it('are 8,820 ayah rows, 114 surah heads and 112 besmeles', () => {
    const lines = pages.flat();
    const count = (kind: string) => lines.filter((line) => line.kind === kind).length;
    expect([pages.length, lines.length]).toEqual([604, 9046]);
    expect([count('ayet'), count('sure_adi'), count('besmele')]).toEqual([8820, 114, 112]);
  });

  it('every surah starts below its own head and besmele', () => {
    const lines = pages.flat();
    const starts = lines.flatMap((line, i) => {
      const head = lines.slice(0, i).findLast((each) => each.kind === 'sure_adi');
      const before = lines[i - 1];
      if (line.kind !== 'ayet' || before === undefined || before.kind === 'ayet') return [];
      return [[line.words.firstWord, head?.kind === 'sure_adi' && head.sure, before.kind]];
    });
    expect(starts).toEqual(
      Array.from({ length: 114 }, (_, i) => [
        `q:${i + 1}:1:1`,
        i + 1,
        [1, 9].includes(i + 1) ? 'sure_adi' : 'besmele',
      ]),
    );
  });

  it('a row knows the mark that the next one starts with, over the end of a page too', () => {
    const rows = pages.flat().filter((line): line is AyahLine => line.kind === 'ayet');
    expect(rows.filter(({ words }) => words.startMark !== null)).toHaveLength(566);
    const bad = rows.filter(
      ({ words }, i) => words.nextStartMark !== (rows[i + 1]?.words.startMark ?? null),
    );
    expect(bad).toEqual([]);
  });

  it('data with a row too many or too few is refused', () => {
    expect(() => readPages(data.satirlar.slice(1))).toThrow(RangeError);
    expect(() => readPages([...data.satirlar, data.satirlar[0]!])).toThrow(RangeError);
  });
});

describe('the text of a page', () => {
  const core = syntheticCore();

  it('comes from core: words, marks, the name of the surah and the besmele', async () => {
    const lines = await loadLines(core.sql, [
      { kind: 'sure_adi', line: 1, sure: 1 },
      {
        kind: 'ayet',
        line: 2,
        words: {
          firstWord: 'q:1:6:2',
          lastWord: 'q:1:7:2',
          startMark: 'q:1:5',
          nextStartMark: 'q:1:7',
        },
        centered: false,
        widthMilli: 1,
        widths: [],
      },
      { kind: 'sure_adi', line: 3, sure: 2 },
      { kind: 'besmele', line: 4, sure: 2 },
    ]);
    expect(lines.map((line) => (line.kind === 'ayet' ? line.items : line.text))).toEqual([
      SURAH_NAME_AR,
      [
        { kind: 'isaret', anchor: 'q:1:5', text: '\u06DD\u0665' },
        { kind: 'kelime', anchor: 'q:1:6:2', text: 'kelime' },
        { kind: 'isaret', anchor: 'q:1:6', text: '\u06DD\u0666' },
        { kind: 'kelime', anchor: 'q:1:7:1', text: 'Deneme' },
        { kind: 'kelime', anchor: 'q:1:7:2', text: 'kelime' },
      ],
      null,
      BESMELE,
    ]);
  });

  it('gives the form of a word and of a mark, and nothing for a word that is not there', async () => {
    expect(await loadForm(core.sql, 'q:1:2:2')).toEqual({ anchor: 'q:1:2:2', text: 'kelime' });
    expect(await loadForm(core.sql, 'q:1:2')).toEqual({ anchor: 'q:1:2', text: '\u06DD\u0662' });
    await expect(loadForm(core.sql, 'q:1:2:9')).rejects.toThrow(RangeError);
  });

  it('every anchor of the list of forms is one of the Quran', () => {
    for (const anchor of formAnchors()) expect(anchor).toMatch(/^q:[0-9]+:[0-9]+(:[0-9]+)?$/);
  });
});

describe('the comparison', () => {
  const COLUMN = 344;
  const drawn: DrawnRow = { fontSize: 20, gap: 4, spread: 'obek' };
  const line: AyahLine = {
    kind: 'ayet',
    line: 5,
    words: { firstWord: 'q:2:1:1', lastWord: 'q:2:1:3', startMark: null, nextStartMark: null },
    centered: false,
    widthMilli: 5600,
    widths: [2000, 1500, 1000, 500],
  };
  const items = [
    ...[1, 2, 3].map((no) => ({ kind: 'kelime' as const, anchor: `q:2:1:${no}`, text: 'x' })),
    { kind: 'isaret' as const, anchor: 'q:2:1', text: 'x' },
  ];
  const widths = [40, 30, 20, 10];
  const exact = (): Box[] => {
    const starts = items.map((_, i) => startsGroup(items, i));
    return itemPositions(widths, starts, drawn, COLUMN).map((x, i) => ({
      x,
      width: widths[i]!,
      advance: widths[i]!,
    }));
  };
  const measured = (change: (boxes: { x: number; width: number; advance: number }[]) => void) => {
    const boxes = exact().map((box) => ({ ...box }));
    change(boxes);
    const measures = newMeasures(COLUMN);
    addRow(measures, 3, line, items, drawn, boxes);
    return measures;
  };
  const over = ({ criteria }: ReturnType<typeof newMeasures>) =>
    Object.entries(criteria)
      .filter(([, { over: count }]) => count > 0)
      .map(([name]) => name);

  it('passes a row that is where it is expected', () => {
    const measures = measured(() => {});
    expect(over(measures)).toEqual([]);
    expect(measures.criteria.genislik.count).toBe(4);
    expect(measures.criteria.dogal.count).toBe(1);
    expect(measureReport(measures)[0]).toBe('Ölçüm sonucu: GEÇTİ');
  });

  it('0.75 dp of a word pass, more does not', () => {
    expect(over(measured((boxes) => (boxes[1]!.advance += 0.74)))).toEqual([]);
    const measures = measured((boxes) => (boxes[1]!.advance -= 0.76));
    expect(over(measures)).toEqual(['genislik']);
    expect(measures.criteria.genislik.examples).toEqual([
      { place: 'q:2:1:2 (3/5)', difference: expect.closeTo(-0.76, 6) },
    ]);
  });

  it('one part in a hundred of the column passes for the row and for a place', () => {
    expect(limitOf('dogal', COLUMN)).toBeCloseTo(3.44);
    // Four words of 0.7 dp too much: none of them fails, the row is 2.8 dp wider.
    expect(over(measured((boxes) => boxes.forEach((box) => (box.advance += 0.7))))).toEqual([]);
    expect(over(measured((boxes) => (boxes[2]!.x += 3.4)))).toEqual([]);
    expect(over(measured((boxes) => (boxes[2]!.x += 3.5)))).toEqual(['yer']);
    expect(over(measured((boxes) => boxes.forEach((box) => (box.advance += 0.9))))).toEqual([
      'genislik',
      'dogal',
    ]);
  });

  it('the rounding of the boxes to pixels is no difference in width', () => {
    // Two pixels of a phone with density 2 on every item: 4 dp over the row.
    expect(over(measured((boxes) => boxes.forEach((box) => (box.width += 1))))).toEqual([]);
  });

  it('a text that broke into two lines does not pass', () => {
    const measures = measured((boxes) => (boxes[0]!.advance = Infinity));
    expect(over(measures)).toEqual(['genislik', 'dogal']);
  });

  it('finds a row that is drawn from left to right', () => {
    const measures = measured((boxes) => {
      const turned = boxes.map((box) => COLUMN - box.x - box.width);
      boxes.forEach((box, i) => (box.x = turned[i]!));
    });
    expect(measures.criteria.sira.over).toBe(3);
  });

  it('keeps the first twenty examples and counts the others', () => {
    const measures = newMeasures(COLUMN);
    const boxes = exact().map((box) => ({ ...box, advance: box.advance + 0.8 }));
    for (let i = 0; i < 10; i++) addRow(measures, i + 1, line, items, drawn, boxes);
    expect(measures.criteria.genislik.over).toBe(40);
    expect(measures.criteria.genislik.examples).toHaveLength(20);
    const report = measureReport(measures);
    expect(report[0]).toBe('Ölçüm sonucu: KALDI');
    expect(report[1]).toMatch(
      /^Kelime genişliği: KALDI · sınır 0,75 dp · en büyük fark \+0,80 dp, q:2:1.* · P95 0,80 dp · aşan 40 \/ 40$/,
    );
    expect(report).toHaveLength(1 + 4 + 20);
    expect(report.at(-1)).toBe('Satırdaki sıra: GEÇTİ · bozuk 0 / 30');
  });

  it('nothing measured is not a pass, and data of another core is an error', () => {
    expect(measureReport(newMeasures(COLUMN))[0]).toBe('Ölçüm sonucu: KALDI');
    expect(() =>
      addRow(newMeasures(COLUMN), 3, line, items.slice(1), drawn, exact().slice(1)),
    ).toThrow(RangeError);
  });
});

describe('the report', () => {
  it('says mean, P95 by the nearest rank and the largest time', () => {
    const times = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(timeLine('Deneme', times)).toBe(
      'Deneme: ortalama 51 ms · P95 95 ms · en çok 100 ms · 100 sayfa',
    );
  });
  it('compares the tours and the first page with their limits', () => {
    const report = tourReport(
      [
        { text: [10], page: [100] },
        { text: [10], page: [101] },
      ],
      ['2000-01-01T00:00:00Z', '2000-01-01T00:01:00Z'],
    );
    expect(report[0]).toBe('1. dolaşım, bitişi 2000-01-01T00:00:00Z');
    expect(report[2]).toMatch(/GEÇTİ$/);
    expect(report[5]).toMatch(/KALDI$/);
    expect(firstPageReport({ font: 40, page: 500 })).toMatch(/GEÇTİ .* 40 ms .* 500 ms$/);
    expect(firstPageReport({ font: 40, page: 501 })).toMatch(/KALDI/);
  });
  it('names what it was measured on, the density included', () => {
    const { column, fontSize } = pageSize({ width: 360, height: 600 }, 3);
    const lines = factLines({
      device: [['Model', 'Deneme X1']],
      language: 'ar_EG',
      rtl: true,
      density: 3,
      column,
      fontSize,
      core: '2000.1.1',
      time: '2000-01-01T00:00:00Z',
    });
    expect(lines).toEqual([
      'Model: Deneme X1',
      'Telefon dili: ar_EG (arayüz sağdan sola)',
      'PixelRatio: 3 (1 piksel 0,33 dp; yerler tam piksele yuvarlanır, genişlikler yuvarlanmaz)',
      'Sütun: 344,00 dp · yazı boyutu: 20,00 dp (60 px)',
      'core: 2000.1.1',
      'Zaman (UTC): 2000-01-01T00:00:00Z',
    ]);
  });
});
