import { readdirSync, readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it, test } from 'vitest';
import {
  listMeals,
  loadAyahs,
  loadMarkers,
  loadMarkersOfKind,
  loadMeals,
  loadPageMap,
  loadSourceCredit,
  loadSourceCredits,
  loadSurah,
  loadSurahs,
  resolveAnchor,
  TextIntegrityError,
  type SqlExecutor,
} from '../src/index.js';
import { addAyah, addUnit, emptyCore, executorOf } from './support/db.js';

const PREFIX = 'bir iki uc dort ';
const log: string[] = [];
let db: DatabaseSync;
let sql: SqlExecutor;

beforeAll(() => {
  db = emptyCore();
  sql = executorOf(db, log);
  for (let i = 1; i <= 7; i++) addAyah(db, `q:1:${i}`, i, ['Deneme', 'metni', `${i}`]);
  addAyah(db, 'q:2:1', 8, ['Deneme'], PREFIX);
  addAyah(db, 'q:2:2', 9, ['Deneme', 'iki']);
  // Rows go in out of order on purpose: the reader must not depend on it.
  addUnit(db, {
    anchor: 'meal:yeni:1:7',
    kind: 'meal',
    text: '',
    ayah: [7, 7],
    attrs: { birlesik_ile: 'meal:yeni:1:6' },
    approved: false,
  });
  addUnit(db, {
    anchor: 'meal:yeni:1:6',
    kind: 'meal',
    text: 'Deneme paragrafi 6',
    ayah: [6, 7],
    attrs: { kapsam: 'q:1:6-7' },
    approved: false,
  });
  for (const meal of ['deneme-sade', 'deneme']) {
    addUnit(db, { anchor: `meal:${meal}:2:1`, kind: 'meal', text: 'Deneme', ayah: [8, 8] });
  }
  db.exec(`
    INSERT INTO page_map VALUES ('medine-604', NULL, 2, NULL, 'q:2:1:1', NULL, 'q:2:2:2', NULL);
    INSERT INTO page_map VALUES ('medine-604', NULL, 1, NULL, 'q:1:1:1', NULL, 'q:1:7:3', NULL);
    INSERT INTO page_map VALUES ('medine-604', NULL, 1, 1, 'q:1:1:1', NULL, 'q:1:2:1', NULL);
    INSERT INTO page_map VALUES ('baska', NULL, 1, NULL, 'q:1:1:1', NULL, 'q:1:2:1', NULL);
    INSERT INTO quran_marker VALUES ('cuz', 1, 'q:1:1', NULL), ('hizb', 1, 'q:1:1', NULL),
      ('cuz', 2, 'q:2:2', NULL), ('secde', 1, 'q:2:1', 'obligatory');
    INSERT INTO sure VALUES (2, 'Deneme B', 'B', 286, '[]'), (1, 'Deneme A', 'A', 7, '[]');
    INSERT INTO attribution VALUES ('deneme-b', 'B', NULL, NULL, 'Atif B', NULL),
      ('deneme-a', 'A', '1.1', 'https://example.org/', 'Atif A', 'Deneme bildirimi');
  `);
});
afterAll(() => db.close());

describe('content queries', () => {
  it('loadAyahs gives the ayahs of a range in order', async () => {
    const ayahs = await loadAyahs(sql, { first: 7, last: 9 });
    expect(ayahs.map((ayah) => ayah.address.anchor)).toEqual(['q:1:7', 'q:2:1', 'q:2:2']);
    expect(ayahs[1]?.besmele?.text).toBe('bir iki uc dort');
    expect(ayahs[2]?.canonical.text).toBe('Deneme iki');
  });

  it('loadAyahs throws when an ayah is not there', async () => {
    const error = await loadAyahs(sql, { first: 9, last: 10 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TextIntegrityError);
    expect(error).toMatchObject({ anchor: 'q:2:3', reason: 'ayet_eksik' });
  });

  it('loadPageMap reads the page rows of the layout only', async () => {
    const result = await loadPageMap(sql);
    if (result.state !== 'eksik') return expect.unreachable();
    expect(result.missing).toHaveLength(602);
    expect(result.missing[0]).toBe(3);
    expect(await loadPageMap(sql, 'baska')).toEqual({
      state: 'bozuk',
      page: 1,
      reason: 'bolunen_ayet',
    });
  });

  it('markers', async () => {
    expect(await loadMarkers(sql, { first: 1, last: 8 })).toEqual([
      { kind: 'cuz', no: 1, anchor: 'q:1:1', secde_turu: null },
      { kind: 'secde', no: 1, anchor: 'q:2:1', secde_turu: 'obligatory' },
    ]);
    expect((await loadMarkersOfKind(sql, 'cuz')).map(({ no }) => no)).toEqual([1, 2]);
  });

  it('surahs and credits', async () => {
    expect((await loadSurahs(sql)).map(({ no }) => no)).toEqual([1, 2]);
    expect(await loadSurah(sql, 2)).toEqual({
      no: 2,
      name: 'Deneme B',
      name_ar: 'B',
      ayah_count: 286,
    });
    expect(await loadSurah(sql, 3)).toBeNull();
    expect((await loadSourceCredits(sql)).map((credit) => credit.source_id)).toEqual([
      'deneme-a',
      'deneme-b',
    ]);
    expect(await loadSourceCredit(sql, 'deneme-a')).toEqual({
      source_id: 'deneme-a',
      title: 'A',
      version: '1.1',
      source_url: 'https://example.org/',
      required_credit: 'Atif A',
      notice_text: 'Deneme bildirimi',
    });
    expect(await loadSourceCredit(sql, 'yok')).toBeNull();
  });

  it('listMeals gives each translation once, also when one name starts with another', async () => {
    expect(await listMeals(sql)).toEqual(['deneme-sade', 'deneme', 'yeni']);
    const empty = emptyCore();
    expect(await listMeals(executorOf(empty))).toEqual([]);
    empty.close();
  });

  it('loadMeals finds a carrier that is outside the range', async () => {
    const [alone] = await loadMeals(sql, 'yeni', { first: 7, last: 7 });
    expect(alone).toMatchObject({ state: 'birlesik_devam', carrier: { ayah: 'q:1:6' } });
    const both = await loadMeals(sql, 'yeni', { first: 5, last: 7 });
    expect(both.map(({ state }) => state)).toEqual(['eksik', 'birlesik', 'birlesik_devam']);
  });
});

describe('only canonical text reaches the reader', () => {
  const FORBIDDEN = [
    // unit_search, unit_fts, unit_tri and the shadow tables of FTS5 (20-arama.sql, 21-arama-iceriksiz.sql)
    /\bunit_(?:search|fts|tri)\w*/i,
    // tr_wide, tr_stem, ar_norm; norm of quran_word; key_wide and key_narrow of tr_form; basliksoz_norm of lugat
    /\b(?:tr_wide|tr_stem|key_wide|key_narrow|(?:\w+_)?norm)\b/i,
    /\bsearch_text\b/i, // editorial database
    /\bMATCH\b/,
    // `SELECT *`, `u.*` and `, *` would read such a column without naming it; COUNT(*) does not
    /\bSELECT\s+(?:(?:DISTINCT|ALL)\s+)?\*|\w\s*\.\s*\*|,\s*\*/i,
  ];
  const isForbidden = (statement: string) => FORBIDDEN.some((pattern) => pattern.test(statement));

  test.each([
    'SELECT rowid FROM unit_fts WHERE unit_fts MATCH ?',
    'SELECT rowid FROM p_x.unit_tri',
    'SELECT rowid FROM unit_fts_data',
    'SELECT rowid FROM unit_search',
    'SELECT tr_wide FROM x',
    'SELECT s.tr_stem FROM x s',
    'SELECT AR_NORM FROM x',
    'SELECT norm FROM quran_word',
    'SELECT basliksoz_norm FROM lugat',
    'SELECT key_wide, key_narrow FROM tr_form',
    'SELECT search_text FROM x',
    'SELECT * FROM unit',
    'SELECT DISTINCT * FROM unit',
    'select\n  * from unit',
    'SELECT u.* FROM unit u',
    'SELECT u . * FROM unit u',
    'SELECT anchor,\n  * FROM unit',
  ])('the guard finds: %j', (statement) => {
    expect(isForbidden(statement)).toBe(true);
  });

  test.each([
    'SELECT COUNT(*) AS n FROM unit',
    'SELECT anchor, text FROM unit WHERE ayah_first * 2 > ?',
    'SELECT successors FROM p_x.unit_redirect WHERE anchor = ?',
  ])('the guard lets through: %j', (statement) => {
    expect(isForbidden(statement)).toBe(false);
  });

  it('the guard knows every search table and search column of the DDL', () => {
    const names = db
      .prepare(
        `SELECT m.name AS tbl, c.name AS col FROM sqlite_master m JOIN pragma_table_info(m.name) c
          WHERE m.type = 'table' AND (m.name LIKE '%search%' OR m.sql LIKE '%USING fts%')`,
      )
      .all() as Array<{ tbl: string; col: string }>;
    expect(new Set(names.map(({ tbl }) => tbl)).size).toBeGreaterThanOrEqual(3);
    const all = names.flatMap(({ tbl, col }) => [tbl, col]).filter((name) => name !== 'rowid');
    expect(all.filter((name) => !isForbidden(name))).toEqual([]);
  });

  it('no statement reads a search table or a normalised column', async () => {
    log.length = 0;
    const range = { first: 1, last: 9 };
    await loadPageMap(sql);
    await loadAyahs(sql, range);
    await loadMarkers(sql, range);
    await loadMarkersOfKind(sql, 'cuz');
    await loadSurahs(sql);
    await loadSurah(sql, 1);
    await listMeals(sql);
    await loadMeals(sql, 'yeni', { first: 7, last: 7 });
    await loadSourceCredits(sql);
    await loadSourceCredit(sql, 'deneme-a');
    const locate = () => ({ state: 'acik', schema: 'main', schemaVersion: 2 }) as const;
    await resolveAnchor({ sql, locate }, 'q:1:1:2');
    await resolveAnchor({ sql, locate }, 'q:3:1');
    expect(log.length).toBeGreaterThanOrEqual(18);
    expect(log.filter(isForbidden)).toEqual([]);
  });

  it('the source has no other SQL and never normalises', () => {
    const dir = new URL('../src/', import.meta.url);
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((name) =>
      name.endsWith('.ts'),
    );
    expect(files.length).toBeGreaterThan(5);
    // The lookups by search key are checked on their own, below.
    for (const file of files.filter((name) => name.replaceAll('\\', '/') !== 'links/lookup.ts')) {
      // Without comments: the stars of a block comment are no column lists.
      const source = readFileSync(new URL(file.replaceAll('\\', '/'), dir), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      if (file === 'queries.ts') expect(source.match(/\bSELECT\b/g)?.length).toBeGreaterThan(9);
      for (const pattern of FORBIDDEN) expect(source, file).not.toMatch(pattern);
      expect(source, file).not.toMatch(/\.normalize\(/);
    }
  });

  it('the lookups by search key select no column of a search table', () => {
    const source = readFileSync(new URL('../src/links/lookup.ts', import.meta.url), 'utf8');
    const selected = [...source.matchAll(/SELECT\s+([\s\S]*?)\s+FROM\b/g)].map((match) => match[1]);
    expect(selected).toEqual(['u.anchor', 'l.root_id, l.etymological_only']);
  });
});
