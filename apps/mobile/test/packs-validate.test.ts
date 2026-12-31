// Tests for src/packs/validate.ts, visibility.ts and version.ts (A23.3, A23.4) with synthetic packs.
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { File as ExpoFile } from 'expo-file-system';
import { appendFileSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Flavor } from '../src/lib/env';
import { validatePack, type ExpectedPack } from '../src/packs/validate';
import { compareVersions } from '../src/packs/version';
import { isPackVisible } from '../src/packs/visibility';
import { File, newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { buildPack, type PackOptions } from './support/packs';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));

const VERSION = '2026.12.1';
const APP = { flavor: 'dev' as Flavor, version: '1.0.0' };
let path: string;

beforeEach(() => {
  path = join(newDocumentRoot(), 'pack.db');
});
afterAll(removeDocumentRoots);

const asExpo = (file: string) => new File(file) as unknown as ExpoFile;

function check(
  pack: PackOptions = {},
  expected: Partial<ExpectedPack> = {},
  app: { flavor: Flavor; version: string } = APP,
) {
  const built = buildPack(path, { version: VERSION, ...pack });
  return validatePack(
    asExpo(path),
    { packId: built.packId, version: VERSION, sizeBytes: built.size_bytes, ...expected },
    app,
  );
}

describe('validatePack', () => {
  it.each([
    'core',
    'tefsir-elmalili',
    'hadis-deneme',
    'test-kucuk',
    'risale-deneme',
    'risale-dizin',
    'kelime-kok',
    'mushaf-b',
    'ses-katalog',
    'ses-zaman-deneme',
  ])('accepts a sound pack: %s', async (packId) => {
    expect(await check({ packId })).toEqual({ ok: true });
  });

  // K-59: the line tables of Mushaf A are optional; without them, or with a damaged one, only Mushaf A stays closed.
  it.each([
    ['none', 'DROP TABLE page_line; DROP TABLE page_layout'],
    ['page_line only', 'DROP TABLE page_layout'],
    ['page_layout only', 'DROP TABLE page_line'],
  ])('accepts a core with line tables: %s', async (_tables, damage) => {
    expect(await check({ packId: 'core', damage })).toEqual({ ok: true });
  });

  // The schema matrix of K-47 item 6; "schema 2 with the table" and "schema 2 without it" for the other kinds are
  // the sound packs above.
  it.each(['core', 'kelime-kok'])(
    'accepts a schema 1 pack without redirects: %s',
    async (packId) => {
      const damage = 'DROP TABLE IF EXISTS unit_redirect; PRAGMA user_version = 1';
      expect(await check({ packId, damage })).toEqual({ ok: true });
    },
  );

  it.each([
    ['core', 'DROP TABLE unit_redirect', 'unit_redirect yok'],
    ['tefsir-elmalili', 'DROP TABLE unit_redirect', 'unit_redirect yok'],
    ['risale-deneme', 'DROP TABLE unit_redirect', 'unit_redirect yok'],
    [
      'kelime-kok',
      'CREATE TABLE unit_redirect (anchor TEXT PRIMARY KEY, successors TEXT NOT NULL)',
      'unit_redirect fazla',
    ],
  ])('rejects the wrong redirect table in %s', async (packId, damage, detail) => {
    expect(await check({ packId, damage })).toEqual({ ok: false, problem: 'integrity', detail });
  });

  // All units retired: the pack has nothing to search, only redirects.
  it.each(['tefsir-elmalili', 'test-kucuk'])(
    'accepts a text pack that holds only redirects: %s',
    async (packId) => {
      const damage = `INSERT INTO unit_redirect VALUES ('rn:test:p1', '[{"anchor":"rn:test:p2"}]')`;
      expect(await check({ packId, units: 0, damage })).toEqual({ ok: true });
    },
  );

  it('rejects a text pack with neither units nor redirects', async () => {
    expect(await check({ packId: 'tefsir-elmalili', units: 0 })).toEqual({
      ok: false,
      problem: 'integrity',
      detail: 'arama metni bos',
    });
  });

  it('reports a missing, an empty and a wrongly sized file', async () => {
    const expected = { packId: 'core', version: VERSION };
    expect(await validatePack(asExpo(path), expected, APP)).toMatchObject({
      problem: 'missing_file',
    });
    expect(asExpo(path).exists).toBe(false);
    writeFileSync(path, '');
    expect(await validatePack(asExpo(path), expected, APP)).toMatchObject({ problem: 'integrity' });
  });

  it.each<[string, PackOptions, Partial<ExpectedPack>, string, RegExp]>([
    ['size', {}, { sizeBytes: 1 }, 'integrity', /^boyut/],
    ['an unknown kind', {}, { packId: 'bilinmeyen' }, 'integrity', /^bilinmeyen paket turu/],
    ['an old schema', { damage: 'PRAGMA user_version = 0' }, {}, 'integrity', /^user_version 0/],
    ['a newer schema', { damage: 'PRAGMA user_version = 3' }, {}, 'app_version', /^user_version 3/],
    ['another pack', { meta: { pack_id: 'mushaf-b' } }, {}, 'integrity', /pack_id/],
    ['another version', { meta: { version: '2026.12.2' } }, {}, 'integrity', /version/],
    [
      'another normalizer',
      { meta: { normalizer_version: '1.1' } },
      {},
      'integrity',
      /normalizer_version/,
    ],
    ['another build type', { flavor: 'public' }, {}, 'not_visible', /flavor public/],
    ['a lost row', { damage: 'DELETE FROM unit WHERE rowid = 1' }, {}, 'integrity', /^unit_count/],
    [
      'an index without the text',
      { damage: "INSERT INTO unit_fts(unit_fts) VALUES('delete-all')" },
      {},
      'integrity',
      /^FTS/,
    ],
    ['no search text', { damage: 'DELETE FROM unit_search' }, {}, 'integrity', /arama metni bos/],
    ['a missing table', { damage: 'DROP TABLE pack_source' }, {}, 'integrity', /pack_source/],
    ['a newer app', {}, { minAppVersion: '1.0.1' }, 'app_version', /^min_app_version/],
  ])('rejects %s', async (_name, pack, expected, problem, detail) => {
    expect(await check(pack, expected)).toEqual({
      ok: false,
      problem,
      detail: expect.stringMatching(detail),
    });
  });

  it('rejects a cut-off file and a file that is not a database', async () => {
    const { size_bytes } = buildPack(path, { version: VERSION, units: 200 });
    truncateSync(path, Math.floor(size_bytes / 2));
    const expected = { packId: 'core', version: VERSION };
    expect(await validatePack(asExpo(path), expected, APP)).toMatchObject({ problem: 'integrity' });

    const text = `${path}.metin`;
    appendFileSync(text, 'Deneme paragrafi 1 '.repeat(100));
    expect(await validatePack(asExpo(text), expected, APP)).toMatchObject({ problem: 'integrity' });
  });

  it('applies the source rule of the build type', async () => {
    const pack = { packId: 'test-kucuk', flavor: 'internal', sources: ['test-kucuk'] };
    expect(await check(pack, {}, { ...APP, flavor: 'internal' })).toEqual({ ok: true });
  });

  it('rejects a pack that does not say where it comes from', async () => {
    expect(await check({ sources: [] })).toMatchObject({ problem: 'integrity' });
  });

  it('does not open a pack with a hidden source', async () => {
    const pack = { flavor: 'public', sources: ['test-kucuk'] };
    expect(await check(pack, {}, { ...APP, flavor: 'public' })).toMatchObject({
      problem: 'not_visible',
    });
  });
});

describe('isPackVisible', () => {
  const plain = ['tanzil-deneme'];
  const fixture = ['tanzil-deneme', 'test-ses'];
  const other = ['test-baska'];

  it.each<[Flavor, string[], boolean]>([
    ['dev', plain, true],
    ['dev', fixture, true],
    ['dev', other, true],
    ['internal', plain, true],
    ['internal', fixture, true],
    ['internal', ['test-kucuk'], true],
    ['internal', other, false],
    ['public', plain, true],
    ['public', fixture, false],
    ['public', ['test-kucuk'], false],
    ['public', other, false],
  ])('%s build, sources %j: %s', (flavor, source_ids, visible) => {
    expect(isPackVisible({ flavor, source_ids }, flavor)).toBe(visible);
  });

  it('never opens a pack of another build type', () => {
    const flavors: Flavor[] = ['dev', 'internal', 'public'];
    for (const app of flavors) {
      for (const flavor of [...flavors, ''].filter((each) => each !== app)) {
        expect(isPackVisible({ flavor, source_ids: plain }, app)).toBe(false);
      }
    }
  });
});

describe('compareVersions', () => {
  it('compares numbers, not text', () => {
    expect(compareVersions('2026.12.10', '2026.12.9')).toBeGreaterThan(0);
    expect(compareVersions('2026.9.1', '2026.12.1')).toBeLessThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(() => compareVersions('1.0-beta', '1.0.0')).toThrow('Surum bicimi');
  });
});
