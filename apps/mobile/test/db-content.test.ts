// Tests for the content connection (A23.3; K-56 item 2) on the real SQL of node:sqlite.
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { ContentDb, MAX_ATTACHED, schemaOf } from '../src/db/content';
import { PackConnections } from '../src/db/packs';
import { nativePath, packFile, packRelativePath, type PackRef } from '../src/db/paths';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { openConnections, SQLiteDatabase } from './support/expo-sqlite';
import { buildPack } from './support/packs';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));

const VERSION = '2026.12.1';
const ref = (packId: string, version = VERSION): PackRef => ({ packId, version });
const diskPath = (pack: PackRef) => (packFile(pack) as unknown as { path: string }).path;
const install = (pack: PackRef, units = 3) => buildPack(diskPath(pack), { ...pack, units });
const hadis = (n: number) => ref(`hadis-deneme-${n}`);
const flush = () => new Promise((done) => setImmediate(done));

const opened: { close(): Promise<void> }[] = [];
let content: ContentDb;

beforeEach(async () => {
  newDocumentRoot();
  install(ref('core'));
  content = await ContentDb.open(VERSION);
  opened.push(content);
});

afterAll(async () => {
  for (const each of opened) await each.close().catch(() => undefined);
  removeDocumentRoots();
});

/** A query that stays open until `finish` is called. */
function longQuery(packs: PackRef[]) {
  let finish!: () => void;
  const gate = new Promise<void>((done) => (finish = done));
  let started!: () => void;
  const running = new Promise<void>((done) => (started = done));
  const done = content.use(packs, async () => {
    started();
    await gate;
  });
  return { finish, running, done };
}

describe('paths', () => {
  it('builds the path from the pack id and the version only', () => {
    expect(packRelativePath(ref('core'))).toBe('core/2026.12.1/pack.db');
    for (const bad of [
      ref('../core'),
      ref('a/b'),
      ref('Core'),
      ref('core', '..'),
      ref('core', '2026.13.1'),
      ref('core', '2026.12.1/..'),
      ref('core\n'),
    ]) {
      expect(() => packFile(bad)).toThrow('Paket adresi gecersiz');
    }
  });

  it('decodes the address into a plain path', () => {
    expect(packFile(ref('core')).uri).toContain('%20');
    expect(nativePath(packFile(ref('core')))).toMatch(/mutalaa a23 ığ-.*\/pack\.db$/);
  });
});

describe('ContentDb', () => {
  it('has core as the main schema and blocks writing', async () => {
    expect(await content.sql.get('SELECT count(*) AS n FROM main.unit')).toEqual({ n: 3 });
    expect(await content.sql.get('PRAGMA query_only')).toEqual({ query_only: 1 });
    await expect(content.sql.all("INSERT INTO pack_source VALUES ('x')")).rejects.toThrow(
      /readonly/,
    );
  });

  it('attaches a pack under a cleaned schema name, search included', async () => {
    install(hadis(1), 5);
    const rows = await content.use([hadis(1)], (sql, [schema]) => {
      expect(schema).toBe('p_hadis_deneme_1');
      return sql.all<{ text: string }>(
        `SELECT u.text FROM ${schema}.unit_fts f JOIN ${schema}.unit u ON u.rowid = f.rowid
         WHERE f.unit_fts MATCH ?`,
        ['"hadisdeneme1" AND "4"'],
      );
    });
    expect(rows).toEqual([{ text: 'Deneme paragrafı 4 (hadis-deneme-1)' }]);
    expect(schemaOf('tefsir-elmalili')).toBe('p_tefsir_elmalili');
  });

  it('detaches the least recently used pack for the ninth one', async () => {
    for (let n = 1; n <= MAX_ATTACHED + 1; n += 1) install(hadis(n));
    for (let n = 1; n <= MAX_ATTACHED; n += 1) await content.use([hadis(n)], async () => {});
    await content.use([hadis(1)], async () => {}); // now pack 2 is the oldest
    await content.use([hadis(9)], async () => {});
    expect(content.attachedPacks).toHaveLength(MAX_ATTACHED);
    expect(content.attachedPacks).not.toContain('hadis-deneme-2');
    expect(content.attachedPacks).toContain('hadis-deneme-1');
    const schemas = await content.sql.all('PRAGMA database_list');
    expect(schemas).toHaveLength(MAX_ATTACHED + 1); // and main
  });

  it('never detaches a leased pack; the next query waits when all are leased', async () => {
    for (let n = 1; n <= MAX_ATTACHED + 1; n += 1) install(hadis(n));
    const oldest = longQuery([hadis(1)]);
    await oldest.running;
    const others = longQuery([2, 3, 4, 5, 6, 7, 8].map(hadis));
    await others.running;

    let ninth = false;
    const waiting = content.use([hadis(9)], async () => {
      ninth = true;
    });
    await flush();
    expect(ninth).toBe(false);
    expect(content.attachedPacks).toHaveLength(MAX_ATTACHED);

    others.finish();
    await waiting;
    expect(content.attachedPacks).toContain('hadis-deneme-1'); // the oldest, but leased
    expect(content.attachedPacks).not.toContain('hadis-deneme-2');
    oldest.finish();
    await Promise.all([oldest.done, others.done]);
  });

  it('attaches the new version after the queries on the old one have ended', async () => {
    const next = ref('hadis-deneme-1', '2026.12.2');
    install(hadis(1), 3);
    install(next, 7);
    const old = longQuery([hadis(1)]);
    await old.running;
    let count: unknown;
    const updated = content.use([next], async (sql, [schema]) => {
      count = await sql.get(`SELECT count(*) AS n FROM ${schema}.unit`);
    });
    await flush();
    expect(count).toBeUndefined();
    old.finish();
    await updated;
    expect(count).toEqual({ n: 7 });
  });

  it('refuses a missing file and does not create it', async () => {
    await expect(content.use([hadis(1)], async () => {})).rejects.toMatchObject({
      code: 'pack_missing',
    });
    expect(packFile(hadis(1)).exists).toBe(false);
    await expect(ContentDb.open('2026.12.9')).rejects.toMatchObject({ code: 'core_missing' });
    expect(packFile(ref('core', '2026.12.9')).exists).toBe(false);
  });

  it('gives the lease back when a query or an attach fails', async () => {
    install(hadis(1));
    await expect(
      content.use([hadis(1)], async () => {
        throw new Error('deneme');
      }),
    ).rejects.toThrow('deneme');
    await expect(content.use([hadis(1), hadis(2)], async () => {})).rejects.toMatchObject({
      code: 'pack_missing',
    });
    await content.close(); // would wait forever for a lost lease
    opened.pop();
  });

  it('refuses core, a repeated pack and more packs than fit', async () => {
    install(hadis(1));
    const run = (packs: PackRef[]) => content.use(packs, async () => {});
    await expect(run([ref('core')])).rejects.toThrow('main');
    await expect(run([hadis(1), ref('hadis-deneme-1', '2026.12.2')])).rejects.toThrow('iki kez');
    await expect(run([1, 2, 3, 4, 5, 6, 7, 8, 9].map(hadis))).rejects.toThrow('en cok 8');
  });

  it('closes the connection even when a pack cannot be detached', async () => {
    install(hadis(1));
    await content.use([hadis(1)], async () => {});
    const open = openConnections().length;
    const run = jest
      .spyOn(SQLiteDatabase.prototype, 'runAsync')
      .mockRejectedValueOnce(new Error('Deneme hatasi'));
    await expect(content.close()).rejects.toThrow('Deneme hatasi');
    expect(openConnections()).toHaveLength(open - 1);
    run.mockRestore();
  });
});

describe('PackConnections', () => {
  it('opens each pack on its own connection, writing blocked, at most three', async () => {
    const packs = new PackConnections();
    opened.push(packs);
    for (const n of [1, 2, 3, 4]) {
      const pack = ref(`mushaf-a-cuz-0${n}`);
      install(pack);
      expect(await packs.use(pack, (sql) => sql.get('PRAGMA query_only'))).toEqual({
        query_only: 1,
      });
    }
    expect(packs.openPacks).toEqual(['mushaf-a-cuz-02', 'mushaf-a-cuz-03', 'mushaf-a-cuz-04']);
    expect(content.attachedPacks).toEqual([]);
  });
});
