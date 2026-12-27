// Tests for the logic of the drawing test (A24.0): the matrix, the samples of the core, the line report, the axis
// meter and the font that is not there.
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { SqlExecutor } from '@mutalaa/reader-core';

import { AxisMeter, verdict } from '../src/features/dev-tools/axis-meter';
import {
  ALIGNMENTS,
  AMIRI_QURAN,
  groupsOf,
  matrix,
  OVERFLOWS,
  paginate,
  quranSize,
  readSamples,
  reportLines,
  SAMPLE_IDS,
  SCALES,
} from '../src/features/dev-tools/draw-test';
import { KFGQPC_FAMILY, loadKfgqpc } from '../src/features/dev-tools/kfgqpc';
import kfgqpcFont from '../src/features/dev-tools/kfgqpc-font';
import { quranRows } from './support/quran-rows';
import { buildPack } from './support/packs';

const mockLoad = jest.fn<(fonts: Record<string, number>) => Promise<void>>();
jest.mock('expo-font', () => ({ loadAsync: (fonts: Record<string, number>) => mockLoad(fonts) }));

beforeEach(() => {
  mockLoad.mockReset().mockResolvedValue(undefined);
});

describe('matrix', () => {
  it.each([
    [[AMIRI_QURAN], 36],
    [[AMIRI_QURAN, KFGQPC_FAMILY], 72],
  ])('has every combination once for %j', (fonts, count) => {
    const cells = matrix(fonts);
    expect(cells).toHaveLength(count);
    expect(new Set(cells.map(({ id }) => id)).size).toBe(count);
    for (const font of fonts)
      for (const sample of SAMPLE_IDS)
        for (const align of ALIGNMENTS)
          for (const overflow of OVERFLOWS)
            for (const scale of SCALES)
              expect(cells).toContainEqual(
                expect.objectContaining({ font, sample, align, overflow, scale }),
              );
  });

  it('covers the dimensions of İ-33', () => {
    expect(AMIRI_QURAN).toBe('AmiriQuran-Regular');
    expect(ALIGNMENTS).toEqual(['right', 'justify', 'center']);
    expect(OVERFLOWS).toEqual(['visible', 'hidden']);
    expect(SCALES).toEqual([1, 2]);
  });

  it.each(SCALES)('loses no cell in groups and pages at scale %d, whatever the height', (scale) => {
    const cells = matrix([AMIRI_QURAN]);
    const expected = cells.filter((cell) => cell.scale === scale).map(({ id }) => id);
    const groups = groupsOf(cells, scale);
    for (const height of [1, 400, 600, 5000]) {
      const shown = paginate(groups, scale, height)
        .flat(2)
        .map(({ id }) => id);
      expect([...shown].sort()).toEqual([...expected].sort());
    }
    expect(paginate(groups, scale, 1)).toHaveLength(groups.length);
    // The cells of a group differ in `overflow` only: they share the mid-line example.
    for (const group of groups) {
      expect(new Set(group.map(({ sample, align }) => `${sample} ${align}`)).size).toBe(1);
    }
  });

  it.each(SCALES)(
    'keeps at least 10 %% of the font size free at the sides at scale %d',
    (scale) => {
      const { fontSize, lineHeight, sideRoom } = quranSize(scale);
      expect(fontSize).toBe(30 * scale);
      expect(lineHeight).toBeCloseTo(fontSize * 2.2);
      expect(sideRoom).toBeGreaterThanOrEqual(fontSize * 0.1);
    },
  );
});

function temporaryFolder(): string {
  const parent = resolve(__dirname, '../../../.tmp/a24');
  mkdirSync(parent, { recursive: true });
  return mkdtempSync(join(parent, 'ornek-'));
}

describe('samples', () => {
  const folder = temporaryFolder();
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  function executor(damage?: string): { sql: SqlExecutor; close: () => void } {
    const path = join(folder, 'core.db');
    buildPack(path, { damage });
    const db = new DatabaseSync(path);
    const sql: SqlExecutor = {
      all: async <Row extends object>(source: string, params: readonly unknown[] = []) =>
        db.prepare(source).all(...(params as string[])) as Row[],
      get: async <Row extends object>(source: string, params: readonly unknown[] = []) =>
        (db.prepare(source).get(...(params as string[])) as Row | undefined) ?? null,
    };
    return { sql, close: () => db.close() };
  }

  it('are cut out of the text of the verse at word borders, by code point', async () => {
    const { rows, vasla, lamElif } = quranRows();
    const { sql, close } = executor(rows);
    const samples = await readSamples(sql);
    close();
    expect({ ...samples.vasla }).toEqual(vasla);
    expect({ ...samples.lamElif }).toEqual(lamElif);
  });

  it('are missing, not made up, when the core has no Quran', async () => {
    const { sql, close } = executor();
    const samples = await readSamples(sql);
    close();
    expect(samples).toMatchObject({ vasla: null, lamElif: null, medde: { source: null } });
  });

  it('has a synthetic one for U+0622: letters without vowel marks', async () => {
    const { sql, close } = executor();
    const { medde } = await readSamples(sql);
    close();
    expect(medde!.lineStart.codePointAt(0)).toBe(0x0622);
    expect(medde!.lineStart).toMatch(/^[\u0621-\u063a ]+$/);
    expect(medde!.midLine.endsWith(` ${medde!.lineStart.split(' ')[0]}`)).toBe(true);
  });
});

describe('line report', () => {
  it('names the first code point of every line and compares the text', () => {
    const text = '\u0622\u0628 \u062b\u062c';
    expect(reportLines(text, [{ text: '\u0622\u0628 ' }, { text: '\u062b\u062c' }])).toEqual({
      starts: ['U+0622', 'U+062B'],
      same: true,
    });
    expect(reportLines(text, [{ text: '\u0622\u0628' }, { text: '\u062b\u062c' }]).same).toBe(
      false,
    );
    // Composed and decomposed are not the same text.
    expect(reportLines('\u0622', [{ text: '\u0627\u0653' }]).same).toBe(false);
    expect(reportLines('', [])).toEqual({ starts: [], same: true });
  });
});

describe('axis meter', () => {
  it('measures each axis from the last touch', () => {
    const meter = new AxisMeter(10);
    meter.place('p', 0);
    meter.place('x', 1000);
    expect(verdict(meter.reading)).toBe('yok');
    meter.scroll('dikey', 'p', 30);
    meter.scroll('dikey', 'p', 10);
    expect(meter.reading.dikey).toEqual({ distance: 50, events: 2 });
    expect(verdict(meter.reading)).toBe('dikey');
    meter.scroll('yatay', 'x', 900);
    expect(verdict(meter.reading)).toBe('ikisi');
    meter.touch();
    expect(verdict(meter.reading)).toBe('yok');
    meter.scroll('yatay', 'x', 700);
    expect(meter.reading.yatay).toEqual({ distance: 200, events: 1 });
    expect(verdict(meter.reading)).toBe('yatay');
  });

  it('does not count rounding, or the way back of a page that was mounted again', () => {
    const meter = new AxisMeter(10);
    meter.place('p', 0);
    meter.scroll('dikey', 'p', 0.5);
    expect(verdict(meter.reading)).toBe('yok');
    meter.scroll('dikey', 'p', 400);
    meter.touch();
    meter.place('p', 0);
    meter.scroll('dikey', 'p', 5);
    expect(meter.reading.dikey.distance).toBe(5);
  });

  it('counts page turns, and keeps them over a touch', () => {
    const meter = new AxisMeter(10);
    meter.settle(10);
    meter.settle(11);
    meter.touch();
    expect(meter.reading).toMatchObject({ page: 11, turns: 1 });
  });
});

describe('KFGQPC', () => {
  it('is null in this repository, and null loads nothing', async () => {
    expect(kfgqpcFont).toBeNull();
    expect(await loadKfgqpc()).toBeNull();
    expect(mockLoad).not.toHaveBeenCalled();
  });

  it('is loaded under its own name when the bundle holds it', async () => {
    expect(await loadKfgqpc(7)).toBe(KFGQPC_FAMILY);
    expect(mockLoad.mock.calls).toEqual([[{ [KFGQPC_FAMILY]: 7 }]]);
  });
});
