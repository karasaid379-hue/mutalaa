// "Cihaz sinamasi" (A23.6, İ-32): the behaviour of the SQLite build of the device that the content connection relies
// on. It runs the ContentDb of the app next to the real core, with nine synthetic packs below packs/ that are deleted
// at the end; reconcilePacks deletes them too when the app is closed half way. A check never throws.
import type { SqlExecutor } from '@mutalaa/reader-core';
import { openDatabaseAsync } from 'expo-sqlite';

import { ContentDb, MAX_ATTACHED, schemaOf } from '@/db/content';
import { nativePath, packDir, packFile, type PackRef } from '@/db/paths';

import type { CheckResult } from './native-checks';

export const DEVICE_CHECKS = [
  'attach',
  'lru',
  'queryOnly',
  'attachQueryOnly',
  'detachQueryOnly',
  'insert',
  'match',
  'uzunSorgu',
] as const;
export type DeviceCheck = (typeof DEVICE_CHECKS)[number];

export interface DeviceCheckResult extends CheckResult {
  id: DeviceCheck;
  ms: number;
}

/** Rows that the long query of the last check counts; about a second on a phone. */
const LONG_QUERY_ROWS = 2_000_000;

const packs: readonly PackRef[] = Array.from({ length: MAX_ATTACHED + 1 }, (_, index) => ({
  packId: `test-sinama-${index + 1}`,
  version: '2026.1.0',
}));
const pack = (n: number): PackRef => packs[n - 1]!;
const schema = (n: number): string => schemaOf(pack(n).packId);
const rowText = (n: number): string => `Deneme paragrafı ${n}`;

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function expectThat(condition: boolean, detail: string): void {
  if (!condition) throw new Error(detail);
}

function deletePacks(): void {
  for (const ref of packs) {
    const folder = packDir(ref).parentDirectory;
    if (folder.exists) folder.delete();
  }
}

async function createPack(n: number): Promise<void> {
  packDir(pack(n)).create({ intermediates: true, idempotent: true });
  const file = packFile(pack(n));
  const db = await openDatabaseAsync(
    file.name,
    { useNewConnection: true },
    nativePath(file.parentDirectory),
  );
  try {
    await db.execAsync(
      'CREATE TABLE kayit (metin TEXT NOT NULL); CREATE VIRTUAL TABLE kayit_fts USING fts5(metin);',
    );
    await db.runAsync('INSERT INTO kayit VALUES (?)', [rowText(n)]);
    // The same word is in every pack, so a search that ignored the schema name would find another row.
    await db.runAsync('INSERT INTO kayit_fts VALUES (?)', [rowText(n)]);
  } finally {
    await db.closeAsync();
  }
}

/** What SQLite itself says is attached, not what ContentDb believes. */
async function attachedSchemas(sql: SqlExecutor): Promise<string[]> {
  const rows = await sql.all<{ name: string }>('PRAGMA database_list');
  return rows.map(({ name }) => name).filter((name) => name !== 'main' && name !== 'temp');
}

async function queryOnly(sql: SqlExecutor): Promise<number | undefined> {
  return (await sql.get<{ query_only: number }>('PRAGMA query_only'))?.query_only;
}

type Check = (content: ContentDb) => Promise<string>;

/** In this order: a check starts from the packs that the one before it left attached. */
const checks: Record<DeviceCheck, Check> = {
  attach: (content) =>
    content.use(packs.slice(0, MAX_ATTACHED), async (sql) => {
      const names = await attachedSchemas(sql);
      expectThat(names.length === MAX_ATTACHED, `${names.length} paket`);
      return `main + ${names.length} paket`;
    }),

  async lru(content) {
    await content.use([pack(1)], async () => {}); // now pack 2 is the oldest
    return content.use([pack(9)], async (sql) => {
      const names = await attachedSchemas(sql);
      const correct =
        names.length === MAX_ATTACHED &&
        names.includes(schema(1)) &&
        names.includes(schema(9)) &&
        !names.includes(schema(2));
      expectThat(correct, names.join(', '));
      return `${schema(9)} geldi, ${schema(2)} gitti`;
    });
  },

  async queryOnly(content) {
    const value = await queryOnly(content.sql);
    expectThat(value === 1, `query_only = ${value}`);
    return 'query_only = 1';
  },

  async attachQueryOnly(content) {
    expectThat(!(await attachedSchemas(content.sql)).includes(schema(2)), `${schema(2)} zaten var`);
    return content.use([pack(2)], async (sql) => {
      const value = await queryOnly(sql);
      expectThat(value === 1, `query_only = ${value}`);
      expectThat((await attachedSchemas(sql)).includes(schema(2)), `${schema(2)} yok`);
      return `${schema(2)} geldi`;
    });
  },

  async detachQueryOnly(content) {
    const oldest = schemaOf(content.attachedPacks[0] ?? '');
    const absent = packs.find(({ packId }) => !content.attachedPacks.includes(packId));
    expectThat(absent !== undefined, 'bağlanmamış paket yok');
    expectThat((await attachedSchemas(content.sql)).includes(oldest), `${oldest} yok`);
    return content.use([absent!], async (sql) => {
      const value = await queryOnly(sql);
      expectThat(value === 1, `query_only = ${value}`);
      expectThat(!(await attachedSchemas(sql)).includes(oldest), `${oldest} hâlâ bağlı`);
      return `${oldest} gitti`;
    });
  },

  // Only a synthetic pack is written to: if the block did not work, the real core would stay as it is.
  insert: (content) =>
    content.use([pack(1)], async (sql) => {
      let message: string | null = null;
      try {
        await sql.all(`INSERT INTO ${schema(1)}.kayit VALUES ('Deneme')`);
      } catch (error) {
        message = messageOf(error);
      }
      const row = await sql.get<{ n: number }>(`SELECT count(*) AS n FROM ${schema(1)}.kayit`);
      expectThat(message !== null && row?.n === 1, `INSERT geçti, ${row?.n} satır`);
      // The text of SQLITE_READONLY.
      expectThat(/readonly/i.test(message!), message!);
      return message!;
    }),

  match: (content) =>
    content.use([pack(1), pack(2)], async (sql) => {
      for (const n of [1, 2]) {
        const rows = await sql.all<{ metin: string }>(
          `SELECT k.metin FROM ${schema(n)}.kayit_fts f JOIN ${schema(n)}.kayit k ON k.rowid = f.rowid
           WHERE f.kayit_fts MATCH ?`,
          ['deneme'],
        );
        expectThat(rows.length === 1 && rows[0]?.metin === rowText(n), JSON.stringify(rows));
      }
      return rowText(1);
    }),

  async uzunSorgu(content) {
    const events: string[] = [];
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const from = Date.now();
    const long = content.use([pack(1)], async (sql) => {
      const query = sql.get<{ n: number }>(
        `WITH RECURSIVE sayi(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM sayi WHERE n < ?)
         SELECT count(*) AS n FROM ${schema(1)}.kayit, sayi`,
        [LONG_QUERY_ROWS],
      );
      started();
      const row = await query;
      events.push('sorgu');
      return { n: row?.n, ms: Date.now() - from };
    });
    // An error before the query starts must not leave the check waiting; it is thrown by Promise.all below.
    await Promise.race([running, long.catch(() => undefined)]);
    // Needs the place of pack 1.
    const others = content.use(packs.slice(1), async (sql) => {
      events.push('digerleri');
      return attachedSchemas(sql);
    });
    const [query, names] = await Promise.all([long, others]);
    expectThat(query.n === LONG_QUERY_ROWS, `${query.n} satır`);
    expectThat(events.join() === 'sorgu,digerleri', events.join());
    expectThat(!names.includes(schema(1)), `${schema(1)} hâlâ bağlı`);
    return `sorgu ${query.ms} ms, sonra DETACH`;
  },
};

let running: Promise<DeviceCheckResult[]> | null = null;

/**
 * Runs the eight checks one after the other; `coreVersion` is the installed core. A call during a run gets the result
 * of that run: the screen can be left and opened again, and a second run would delete the packs of the first.
 */
export function runDeviceTest(coreVersion: string): Promise<DeviceCheckResult[]> {
  running ??= run(coreVersion).finally(() => {
    running = null;
  });
  return running;
}

async function run(coreVersion: string): Promise<DeviceCheckResult[]> {
  const results: DeviceCheckResult[] = [];
  let content: ContentDb | null = null;
  try {
    deletePacks();
    for (let n = 1; n <= packs.length; n += 1) await createPack(n);
    content = await ContentDb.open(coreVersion);
    for (const id of DEVICE_CHECKS) {
      const from = Date.now();
      let result: CheckResult;
      try {
        result = { status: 'tamam', detail: await checks[id](content) };
      } catch (error) {
        result = { status: 'hata', detail: messageOf(error) };
      }
      results.push({ id, ...result, ms: Date.now() - from });
    }
  } catch (error) {
    // The preparation failed: every check that did not run says why.
    const detail = messageOf(error);
    for (const id of DEVICE_CHECKS.slice(results.length)) {
      results.push({ id, status: 'hata', detail, ms: 0 });
    }
  } finally {
    await content?.close().catch(() => undefined);
    try {
      deletePacks();
    } catch {
      // reconcilePacks deletes what is left at the next start.
    }
  }
  return results;
}
