import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, test } from 'vitest';
import {
  resolveAnchor,
  type PackLocation,
  type ResolvedTarget,
  type ResolveResult,
} from '../src/index.js';
import { parseSuccessors } from '../src/resolve.js';
import { addAyah, addUnit, emptyCore, executorOf, type UnitInput } from './support/db.js';

/** Unit names are short here: `a` is rn:deneme:a:p1. */
const rn = (name: string) => `rn:deneme:${name}:p1`;
const to = (name: string, from?: number, end?: number, delta?: number) => ({
  anchor: rn(name),
  ...(from !== undefined && { from, to: end, delta }),
});
const text = (length: number) => 'x'.repeat(length);

interface Setup {
  units?: Record<string, Omit<UnitInput, 'anchor' | 'kind'>>;
  redirects?: Record<string, unknown>;
  places?: Record<string, PackLocation>;
  schemaVersion?: number;
}

function setup({ units = {}, redirects = {}, places = {}, schemaVersion = 2 }: Setup) {
  const db = emptyCore();
  for (const [name, unit] of Object.entries(units)) {
    addUnit(db, { anchor: rn(name), kind: 'risale', ...unit });
  }
  for (const [name, successors] of Object.entries(redirects)) {
    db.prepare('INSERT INTO unit_redirect VALUES (?, ?)').run(
      rn(name),
      typeof successors === 'string' ? successors : JSON.stringify(successors),
    );
  }
  const log: string[] = [];
  const located: string[] = [];
  const context = {
    sql: executorOf(db, log),
    locate: (unit: string): PackLocation => {
      located.push(unit);
      return places[unit] ?? { state: 'acik', schema: 'main', schemaVersion };
    },
  };
  return { db, log, located, resolve: (anchor: string) => resolveAnchor(context, anchor) };
}

const active = (name: string, start?: number, end?: number): ResolvedTarget => ({
  state: 'etkin',
  anchor: start === undefined ? rn(name) : `${rn(name)}@${start}-${end}`,
  unit: rn(name),
  span: start === undefined || end === undefined ? null : { start, end },
  rangeLost: false,
});
const lost = (name: string): ResolvedTarget =>
  ({ ...active(name), rangeLost: true }) as ResolvedTarget;
const targets = (result: ResolveResult) =>
  result.state === 'yonlendirildi' ? result.targets : expect.unreachable(result.state);

describe('an active unit', () => {
  const units = {
    a: {
      text: text(10),
      sentences: [
        [0, 4],
        [5, 10],
      ] as Array<[number, number]>,
    },
  };

  it('keeps a range that is inside the text, and a sentence that exists', async () => {
    const { resolve } = setup({ units });
    expect(await resolve(rn('a'))).toEqual({ ...active('a'), moved: [] });
    expect(await resolve(`${rn('a')}@2-10`)).toEqual({ ...active('a', 2, 10), moved: [] });
    expect(await resolve(`${rn('a')}:s2`)).toEqual({
      ...active('a'),
      anchor: `${rn('a')}:s2`,
      span: { start: 5, end: 10 },
      moved: [],
    });
  });

  it('goes to the unit only when the range passes the end or the sentence is not there', async () => {
    const { resolve } = setup({ units });
    for (const place of ['@2-11', '@10-12', ':s3']) {
      expect(await resolve(rn('a') + place)).toEqual({ ...lost('a'), moved: [] });
    }
  });

  it('counts code points', async () => {
    const { resolve } = setup({ units: { a: { text: String.fromCodePoint(0x1f600, 0x1f600) } } });
    expect(await resolve(`${rn('a')}@0-2`)).toMatchObject({ rangeLost: false });
    expect(await resolve(`${rn('a')}@0-3`)).toMatchObject({ rangeLost: true });
  });

  it('checks the words of an ayah; an ayah range is opened at its first ayah', async () => {
    const { db, resolve } = setup({});
    addAyah(db, 'q:3:5', 298, ['Deneme', 'metni']);
    const base = { state: 'etkin', unit: 'q:3:5', span: null, rangeLost: false, moved: [] };
    for (const anchor of ['q:3:5', 'q:3:5:2', 'q:3:5:1-2', 'q:3:5-7']) {
      expect(await resolve(anchor)).toEqual({ ...base, anchor });
    }
    expect(await resolve('q:3:5:2-3')).toEqual({ ...base, anchor: 'q:3:5', rangeLost: true });
  });
});

describe('a split unit stays active', () => {
  // The old text had 20 characters; [12, 20) is in b now.
  const units = {
    a: { text: text(11), successors: [to('b', 12, 20, -12)] },
    b: { text: text(8) },
  };

  it('opens the unit; its successors are not a redirect', async () => {
    const { resolve } = setup({ units });
    expect(await resolve(rn('a'))).toEqual({ ...active('a'), moved: [] });
    expect(await resolve(`${rn('a')}@0-11`)).toEqual({ ...active('a', 0, 11), moved: [] });
  });

  it('shows where the range went', async () => {
    const { resolve } = setup({ units });
    const moved = [active('b', 1, 4)];
    expect(await resolve(`${rn('a')}@13-16`)).toEqual({ ...lost('a'), moved });
    // over the cut: the second half is in b, the first half is not marked
    const both = [active('b', 0, 3)];
    expect(await resolve(`${rn('a')}@8-15`)).toEqual({ ...lost('a'), moved: both });
  });

  it('is followed when a redirect leads into the part that moved', async () => {
    // z was merged into a behind [0, 12); later a was split there again.
    const { resolve } = setup({ units, redirects: { z: [to('a', 0, 8, 12)] } });
    expect(targets(await resolve(rn('z')))).toEqual([active('b')]);
    expect(targets(await resolve(`${rn('z')}@2-5`))).toEqual([active('b', 2, 5)]);
  });

  it('a split and a merge back do not go round in circles', async () => {
    const { resolve } = setup({
      units: { a: { text: text(5), successors: [to('b', 12, 20, -12)] } },
      redirects: { b: [to('a', 0, 8, 12)] },
    });
    expect(targets(await resolve(`${rn('b')}@0-3`))).toEqual([lost('a')]);
    expect(await resolve(`${rn('a')}@12-14`)).toEqual({ ...lost('a'), moved: [lost('a')] });
  });

  it('leads from a sentence that is not here any more to the units that took text', async () => {
    const { resolve } = setup({
      units: {
        a: { text: text(11), sentences: [[0, 11]], successors: [to('b', 12, 20, -12), to('c')] },
        b: { text: text(8), sentences: [[0, 8]] },
      },
      redirects: { c: [to('d')] },
      places: { [rn('d')]: { state: 'paket_yok' } },
    });
    expect(await resolve(`${rn('a')}:s1`)).toMatchObject({ rangeLost: false, moved: [] });
    expect(await resolve(`${rn('a')}:s2`)).toEqual({
      ...lost('a'),
      moved: [lost('b'), { state: 'paket_yok', anchor: rn('d') }],
    });
  });

  it('damaged successors do not hide a unit that can be read', async () => {
    const { resolve } = setup({ units: { a: { text: text(5), successors: '{' } } });
    expect(await resolve(`${rn('a')}@4-9`)).toEqual({ ...lost('a'), moved: [] });
    expect(await resolve(`${rn('a')}:s4`)).toEqual({ ...lost('a'), moved: [] });
  });
});

describe('a retired unit', () => {
  it('merged: the range moves by delta, a unit without a range goes to its part', async () => {
    const { resolve } = setup({
      units: { a: { text: text(20) } },
      redirects: { b: [to('a', 0, 8, 12)] },
    });
    expect(await resolve(`${rn('b')}@2-5`)).toEqual({
      state: 'yonlendirildi',
      anchor: `${rn('b')}@2-5`,
      targets: [active('a', 14, 17)],
    });
    expect(targets(await resolve(rn('b')))).toEqual([active('a', 12, 20)]);
    expect(targets(await resolve(`${rn('b')}:s1`))).toEqual([lost('a')]);
  });

  it('renamed: the whole unit is the whole new unit', async () => {
    const { resolve } = setup({
      units: { a: { text: text(8) } },
      redirects: { b: [to('a', 0, 8, 0)] },
    });
    expect(targets(await resolve(rn('b')))).toEqual([active('a')]);
    expect(targets(await resolve(`${rn('b')}@0-8`))).toEqual([active('a', 0, 8)]);
  });

  it('deleted: navigation only', async () => {
    const { resolve } = setup({ units: { a: { text: text(8) } }, redirects: { b: [to('a')] } });
    expect(targets(await resolve(rn('b')))).toEqual([active('a')]);
    expect(targets(await resolve(`${rn('b')}@0-3`))).toEqual([lost('a')]);
  });

  it('a range does not come back after a step that was navigation only', async () => {
    // b was deleted and leads to c; c was merged into d later. d@12-20 is the text of c, not of b.
    const { resolve } = setup({
      units: { d: { text: text(20) } },
      redirects: { b: [to('c')], c: [to('d', 0, 8, 12)] },
    });
    // Nothing was asked for but the unit, so nothing is lost either.
    expect(targets(await resolve(rn('b')))).toEqual([active('d')]);
    expect(targets(await resolve(`${rn('b')}@0-3`))).toEqual([lost('d')]);
    expect(targets(await resolve(`${rn('b')}:s1`))).toEqual([lost('d')]);
    expect(targets(await resolve(rn('c')))).toEqual([active('d', 12, 20)]);
  });

  it('a unit without a range keeps its place over several moves', async () => {
    const { resolve } = setup({
      units: { d: { text: text(20) } },
      redirects: { b: [to('c', 0, 8, 0)], c: [to('d', 0, 8, 12)] },
    });
    expect(targets(await resolve(rn('b')))).toEqual([active('d', 12, 20)]);
  });

  it('after a lost range the branch still leads to the unit that has the text', async () => {
    // d was split at 12 after the merge: the text of c is in e now.
    const { resolve } = setup({
      units: { d: { text: text(11), successors: [to('e', 12, 20, -12)] }, e: { text: text(8) } },
      redirects: { b: [to('c')], c: [to('d', 0, 8, 12)] },
    });
    expect(targets(await resolve(rn('b')))).toEqual([active('e')]);
    expect(targets(await resolve(`${rn('b')}@0-3`))).toEqual([lost('e')]);
  });

  it('does not cut a range that the successors do not cover', async () => {
    const { resolve } = setup({
      units: { a: { text: text(20) }, c: { text: text(20) } },
      redirects: {
        b: [to('a', 0, 8, 12)],
        x: [to('a', 0, 5, 0), to('c', 10, 20, -10)],
        y: [to('b')],
        z: [to('x', 0, 20, 0)],
      },
    });
    expect(targets(await resolve(`${rn('b')}@6-12`))).toEqual([lost('a')]); // past the end
    expect(targets(await resolve(`${rn('x')}@3-15`))).toEqual([lost('a'), lost('c')]); // a gap
    expect(targets(await resolve(`${rn('z')}@3-15`))).toEqual([lost('a'), lost('c')]); // one step later
    // inside one part: nothing is cut there, the other target has nothing of it
    expect(targets(await resolve(`${rn('x')}@1-5`))).toEqual([active('a', 1, 5), lost('c')]);
  });

  it('keeps a range that two successors cover together', async () => {
    const { resolve } = setup({
      units: { a: { text: text(20) }, c: { text: text(20) } },
      // stored out of order on purpose
      redirects: { x: [to('c', 5, 20, -5), to('a', 0, 5, 3)] },
    });
    expect(targets(await resolve(`${rn('x')}@3-15`))).toEqual([
      active('c', 0, 10),
      active('a', 6, 8),
    ]);
    expect(targets(await resolve(`${rn('x')}@0-20`))).toEqual([
      active('c', 0, 15),
      active('a', 3, 8),
    ]);
  });

  it('an ayah as the target is navigation only: it takes no code point range', async () => {
    const { db, resolve } = setup({
      redirects: { b: [{ anchor: 'q:3:5', from: 0, to: 4, delta: 0 }] },
    });
    addAyah(db, 'q:3:5', 298, ['Deneme', 'metni']);
    const ayah = { state: 'etkin', anchor: 'q:3:5', unit: 'q:3:5', span: null };
    expect(targets(await resolve(rn('b')))).toEqual([{ ...ayah, rangeLost: false }]);
    expect(targets(await resolve(`${rn('b')}@1-3`))).toEqual([{ ...ayah, rangeLost: true }]);
  });

  it('a target that became shorter gets no range', async () => {
    const { resolve } = setup({
      units: { a: { text: text(15) } },
      redirects: { b: [to('a', 0, 8, 12)] },
    });
    expect(targets(await resolve(`${rn('b')}@1-3`))).toEqual([active('a', 13, 15)]);
    expect(targets(await resolve(`${rn('b')}@1-4`))).toEqual([lost('a')]);
  });

  it('gives every target in the stored order, each with its own state', async () => {
    const { resolve } = setup({
      units: { a: { text: text(8) }, c: { text: text(8) } },
      redirects: {
        x: [to('c', 0, 5, 0), to('yok'), to('gizli'), to('indir'), to('d'), to('a', 5, 9, -5)],
        d: '[]',
      },
      places: { [rn('gizli')]: { state: 'gorunur_degil' }, [rn('indir')]: { state: 'paket_yok' } },
    });
    expect(targets(await resolve(`${rn('x')}@2-7`))).toEqual([
      active('c', 2, 5),
      { state: 'bulunamadi', anchor: rn('yok') },
      { state: 'gorunur_degil', anchor: rn('gizli') },
      { state: 'paket_yok', anchor: rn('indir') },
      { state: 'bozuk', anchor: rn('d'), reason: 'yonlendirme' },
      active('a', 0, 2),
    ]);
  });

  it('branches that meet again give the target once, where it was first seen', async () => {
    const { resolve } = setup({
      units: { son: { text: text(20) }, tek: { text: text(5) } },
      redirects: {
        x: [to('sol', 0, 10, 0), to('tek'), to('sag', 10, 20, -10)],
        sol: [to('son', 0, 10, 0)],
        sag: [to('son', 0, 10, 10)],
        y: [to('b1'), to('b2')],
        b1: [to('son')],
        b2: [to('tek'), to('son')],
      },
    });
    // same address, other range: both stay
    expect(targets(await resolve(rn('x')))).toEqual([
      active('son', 0, 10),
      active('tek'),
      active('son', 10, 20),
    ]);
    expect(targets(await resolve(rn('y')))).toEqual([active('son'), active('tek')]);
  });

  it('a circle is an error on its own branch only', async () => {
    const { resolve } = setup({
      units: { a: { text: text(5) } },
      redirects: {
        p: [to('r')],
        r: [to('p')],
        s: [to('t'), to('a')],
        t: [to('s')],
        u: [to('u')],
      },
    });
    const circle = { state: 'bozuk', reason: 'dongu' };
    expect(await resolve(rn('p'))).toEqual({ ...circle, anchor: rn('p') });
    expect(await resolve(rn('u'))).toEqual({ ...circle, anchor: rn('u') });
    expect(targets(await resolve(rn('s')))).toEqual([{ ...circle, anchor: rn('s') }, active('a')]);
  });

  it('accepts 8 steps and rejects 9', async () => {
    const redirects = Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [`z${i}`, [to(`z${i + 1}`, 0, 5, 0)]]),
    );
    const { resolve } = setup({ units: { z9: { text: text(5) } }, redirects });
    expect(targets(await resolve(`${rn('z1')}@1-2`))).toEqual([active('z9', 1, 2)]);
    expect(await resolve(rn('z0'))).toEqual({
      state: 'bozuk',
      anchor: rn('z0'),
      reason: 'derinlik',
    });
  });
});

describe('packs', () => {
  it('reports the state of the pack without reading it', async () => {
    const { log, resolve } = setup({
      places: { [rn('a')]: { state: 'paket_yok' }, [rn('b')]: { state: 'gorunur_degil' } },
    });
    expect(await resolve(`${rn('a')}@1-2`)).toEqual({
      state: 'paket_yok',
      anchor: `${rn('a')}@1-2`,
    });
    expect(await resolve(rn('b'))).toEqual({ state: 'gorunur_degil', anchor: rn('b') });
    expect(log).toEqual([]);
  });

  it('schema 1 has no redirects: the table is not asked for', async () => {
    const old = setup({ schemaVersion: 1 });
    old.db.exec('DROP TABLE unit_redirect');
    expect(await old.resolve(rn('a'))).toEqual({ state: 'bulunamadi', anchor: rn('a') });
    expect(old.log.join()).not.toContain('unit_redirect');
    const current = setup({});
    expect(await current.resolve(rn('a'))).toEqual({ state: 'bulunamadi', anchor: rn('a') });
    expect(current.log.join()).toContain('unit_redirect');
  });

  it('reads each unit from the schema that the app gives, once', async () => {
    const { db, located, resolve } = setup({
      units: { a: { text: text(3) } },
      redirects: { b: [to('a', 0, 1, 0), to('c')], c: [to('a')] },
      places: { [rn('b')]: { state: 'acik', schema: 'p_yan', schemaVersion: 2 } },
    });
    db.exec(`ATTACH ':memory:' AS p_yan;
      CREATE TABLE p_yan.unit AS SELECT * FROM main.unit WHERE 0;
      CREATE TABLE p_yan.unit_redirect AS SELECT * FROM main.unit_redirect;
      DELETE FROM main.unit_redirect WHERE anchor = '${rn('b')}'`);
    expect(targets(await resolve(rn('b')))).toEqual([active('a', 0, 1), active('a')]);
    expect(located).toEqual([rn('b'), rn('a'), rn('c')]);
  });

  it('refuses a schema name that is not an identifier', async () => {
    const db = new DatabaseSync(':memory:');
    const locate = () => ({ state: 'acik', schema: 'x; DROP', schemaVersion: 2 }) as const;
    await expect(resolveAnchor({ sql: executorOf(db), locate }, rn('a'))).rejects.toThrow('Sema');
    db.close();
  });

  test.each(['', 'q:2:999', 'Bakara 255', 'rn:deneme:a:p1@5-5'])('not an anchor: %j', async (s) => {
    const { located, resolve } = setup({});
    expect(await resolve(s)).toEqual({ state: 'bozuk', anchor: s, reason: 'capa' });
    expect(located).toEqual([]);
  });
});

describe('parseSuccessors', () => {
  it('reads both forms', () => {
    expect(parseSuccessors(JSON.stringify([to('a', 3, 9, -3), to('b')]))).toEqual([
      { anchor: rn('a'), move: { from: 3, to: 9, delta: -3 } },
      { anchor: rn('b') },
    ]);
    expect(parseSuccessors(JSON.stringify([to('a', 0, 5, 0), to('b', 5, 9, -5)]))).toHaveLength(2);
  });

  test.each<[string, unknown]>([
    ['an empty list', []],
    ['an object', to('a')],
    ['no anchor', [{ from: 0, to: 1, delta: 0 }]],
    ['an invalid anchor', [{ anchor: 'q:2:999' }]],
    ['a range as the target', [{ anchor: `${rn('a')}@0-4` }]],
    ['a sentence as the target', [{ anchor: `${rn('a')}:s1` }]],
    ['a word as the target', [{ anchor: 'q:2:255:3' }]],
    ['an ayah range as the target', [{ anchor: 'q:2:255-257' }]],
    ['a topic as the target', [{ anchor: 'konu:deneme' }]],
    ['only from', [{ ...to('a'), from: 0 }]],
    ['no delta', [{ ...to('a'), from: 0, to: 4 }]],
    ['null values', [{ ...to('a'), from: null, to: null, delta: null }]],
    ['a text as a number', [{ ...to('a'), from: '0', to: 4, delta: 0 }]],
    ['a fraction', [to('a', 0, 4.5, 0)]],
    ['a negative start', [to('a', -1, 4, 1)]],
    ['an empty range', [to('a', 4, 4, 0)]],
    ['a target before the text', [to('a', 2, 4, -3)]],
    ['a target twice', [to('a', 0, 2, 0), to('a', 2, 4, 0)]],
    ['ranges that overlap', [to('a', 0, 3, 0), to('b', 2, 4, 0)]],
  ])('rejects %s', (_name, value) => {
    expect(parseSuccessors(JSON.stringify(value))).toBeNull();
  });

  it('rejects text that is not JSON', () => {
    expect(parseSuccessors('[')).toBeNull();
  });
});
