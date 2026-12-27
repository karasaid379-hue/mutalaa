// Validation of a pack file before it is used (Icerik paketleri 8, step 5). The SHA-256 of the file is checked by the
// caller, which knows the expected value; quick_check does not replace it (it misses a damaged index).
import paketler from '@mutalaa/content-schema/sql/paketler.json';
import { NORMALIZER_VERSION } from '@mutalaa/search';
import type { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { PackRef } from '@/db/paths';
import { openPackFile } from '@/db/readonly';
import type { Flavor } from '@/lib/env';
import { compareVersions } from './version';
import { isPackVisible } from './visibility';

/** Pack schema versions (`PRAGMA user_version`) that this app can read. */
export const PACK_SCHEMA_MIN = 1;
export const PACK_SCHEMA_MAX = 2;

/** From this version on a pack with text units carries `unit_redirect`, and no other pack does (K-47 item 6). */
const REDIRECT_SCHEMA = 2;

/** The values of `installed_pack.state_reason`. */
export type PackProblem = 'missing_file' | 'integrity' | 'not_visible' | 'app_version';

export type PackValidation =
  | { ok: true }
  /** `detail` is for the development log and the tests. */
  | { ok: false; problem: PackProblem; detail: string };

export interface ExpectedPack extends PackRef {
  sizeBytes?: number;
  /** From the manifest; the pack file does not carry it. */
  minAppVersion?: string;
}

const failed = (problem: PackProblem, detail: string): PackValidation => ({
  ok: false,
  problem,
  detail,
});

/** Which tables a pack has follows from the DDL files of its kind (paketler.json is the single source). */
function tablesOf(packId: string) {
  const kind = Object.values(paketler.turler).find(({ desen }) => new RegExp(desen).test(packId));
  if (!kind) return null;
  const ddl: readonly string[] = kind.ddl;
  return {
    unit: ddl.includes('10-metin.sql'),
    redirect: ddl.includes('13-yonlendirme.sql'),
    search: ddl.includes('20-arama.sql'),
    /** Contentless FTS: the pack holds the index but not the indexed text. */
    contentlessSearch: ddl.includes('21-arama-iceriksiz.sql'),
  };
}

const FTS_COLUMNS = ['tr_wide', 'tr_stem', 'ar_norm'] as const;

/** A word of the pack and the row it comes from. */
async function sampleWord(db: SQLiteDatabase, contentless: boolean) {
  if (contentless) {
    const row = await db.getFirstAsync<{ term: string; doc: number }>(
      'SELECT term, doc FROM temp.yoklama LIMIT 1',
    );
    return row && { word: row.term, rowid: row.doc };
  }
  for (const column of FTS_COLUMNS) {
    const row = await db.getFirstAsync<{ rowid: number; text: string }>(
      `SELECT rowid, ${column} AS text FROM unit_search WHERE trim(${column}) <> '' LIMIT 1`,
    );
    const word = row?.text.split(/\s+/).find((part) => /[\p{L}\p{N}]/u.test(part));
    if (row && word) return { word, rowid: row.rowid };
  }
  return null;
}

async function checkContent(
  db: SQLiteDatabase,
  expected: ExpectedPack,
  tables: NonNullable<ReturnType<typeof tablesOf>>,
  flavor: Flavor,
): Promise<PackValidation> {
  const schema = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;'))
    ?.user_version;
  if (schema === undefined || schema < PACK_SCHEMA_MIN) {
    return failed('integrity', `user_version ${schema}`);
  }
  if (schema > PACK_SCHEMA_MAX) return failed('app_version', `user_version ${schema}`);

  const meta = new Map(
    (await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM pack_meta')).map(
      (row) => [row.key, row.value],
    ),
  );
  for (const [key, value] of [
    ['pack_id', expected.packId],
    ['version', expected.version],
    ['normalizer_version', NORMALIZER_VERSION],
  ] as const) {
    if (meta.get(key) !== value) return failed('integrity', `pack_meta.${key} ${meta.get(key)}`);
  }

  const sources = await db.getAllAsync<{ source_id: string }>('SELECT source_id FROM pack_source');
  const origin = {
    flavor: meta.get('flavor') ?? '',
    source_ids: sources.map((row) => row.source_id),
  };
  // Without its sources nobody can say whether the pack may be shown; the Publisher always writes them.
  if (sources.length === 0) return failed('integrity', 'pack_source bos');
  if (!isPackVisible(origin, flavor)) return failed('not_visible', `flavor ${origin.flavor}`);

  const check = await db.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check(1);');
  if (check?.quick_check !== 'ok') return failed('integrity', `quick_check ${check?.quick_check}`);

  if (schema >= REDIRECT_SCHEMA) {
    const table = await db.getFirstAsync(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'unit_redirect'",
    );
    if ((table !== null) !== tables.redirect) {
      return failed('integrity', tables.redirect ? 'unit_redirect yok' : 'unit_redirect fazla');
    }
  }

  if (tables.unit) {
    const row = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM unit');
    if (row === null || String(row.n) !== meta.get('unit_count')) {
      return failed('integrity', `unit_count ${meta.get('unit_count')}, satir ${row?.n}`);
    }
  }
  // A pack whose units were all retired carries only redirects (K-47 item 6): there is no text to probe.
  let redirectsOnly = false;
  if (schema >= REDIRECT_SCHEMA && tables.redirect && meta.get('unit_count') === '0') {
    const row = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM unit_redirect');
    redirectsOnly = (row?.n ?? 0) > 0;
  }
  if ((tables.search || tables.contentlessSearch) && !redirectsOnly) {
    const sample = await sampleWord(db, tables.contentlessSearch);
    if (sample === null) return failed('integrity', 'arama metni bos');
    const found = await db.getFirstAsync(
      'SELECT rowid FROM unit_fts WHERE unit_fts MATCH ? AND rowid = ?',
      [`"${sample.word.replaceAll('"', '""')}"`, sample.rowid],
    );
    if (found === null) return failed('integrity', 'FTS yoklamasi satiri bulmadi');
  }
  return { ok: true };
}

export async function validatePack(
  file: File,
  expected: ExpectedPack,
  app: { flavor: Flavor; version: string },
): Promise<PackValidation> {
  if (!file.exists) return failed('missing_file', 'dosya yok');
  if (file.size === 0) return failed('integrity', 'dosya bos');
  if (expected.sizeBytes !== undefined && file.size !== expected.sizeBytes) {
    return failed('integrity', `boyut ${file.size}, beklenen ${expected.sizeBytes}`);
  }
  if (
    expected.minAppVersion !== undefined &&
    compareVersions(expected.minAppVersion, app.version) > 0
  ) {
    return failed('app_version', `min_app_version ${expected.minAppVersion}`);
  }
  const tables = tablesOf(expected.packId);
  if (tables === null) return failed('integrity', `bilinmeyen paket turu ${expected.packId}`);

  let db: SQLiteDatabase | undefined;
  try {
    db = await openPackFile(file, expected.packId, async (opened) => {
      // The vocabulary of the index is read through a temporary table, which must exist before writing is off.
      if (tables.contentlessSearch) {
        await opened.execAsync(
          "CREATE VIRTUAL TABLE temp.yoklama USING fts5vocab(main, 'unit_fts', 'instance');",
        );
      }
    });
    return await checkContent(db, expected, tables, app.flavor);
  } catch (error) {
    // Not a database, a missing table, a malformed page.
    return failed('integrity', error instanceof Error ? error.message : String(error));
  } finally {
    await db?.closeAsync();
  }
}
