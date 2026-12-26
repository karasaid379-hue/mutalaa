// The content connection (Mobil mimari 6.3; K-56 item 2): `core` is the main schema, other text packs are attached
// to it. Packs that no query joins (mushaf, audio) are in packs.ts.
import type { SqlExecutor } from '@mutalaa/reader-core';
import type { SQLiteDatabase } from 'expo-sqlite';
import { AppError } from '@/lib/errors';
import { LeasePool } from './lease-pool';
import { nativePath, packFile, type PackRef } from './paths';
import { assertPackFile, executorOf, openPackFile } from './readonly';

/** Packs attached next to `core`; the limit of SQLite is 10. */
export const MAX_ATTACHED = 8;

/** A schema name cannot be a parameter, so it is built from the checked pack id only. */
export function schemaOf(packId: string): string {
  return `p_${packId.replace(/[^a-z0-9]/g, '_')}`;
}

export class ContentDb {
  readonly #db: SQLiteDatabase;
  readonly #attached: LeasePool<string>;
  readonly sql: SqlExecutor;
  /** Version of `core`; the query keys of its content end with it. */
  readonly coreVersion: string;

  private constructor(db: SQLiteDatabase, coreVersion: string) {
    this.#db = db;
    this.coreVersion = coreVersion;
    this.sql = executorOf(db);
    this.#attached = new LeasePool({
      max: MAX_ATTACHED,
      open: async (ref) => {
        if (ref.packId === 'core') throw new Error("core ATTACH edilmez; semasi 'main'.");
        const file = packFile(ref);
        assertPackFile(file, ref.packId);
        const schema = schemaOf(ref.packId);
        await db.runAsync(`ATTACH DATABASE ? AS ${schema}`, [nativePath(file)]);
        return schema;
      },
      close: async (schema) => {
        await db.runAsync(`DETACH DATABASE ${schema}`);
      },
    });
  }

  static async open(coreVersion: string): Promise<ContentDb> {
    try {
      return new ContentDb(
        await openPackFile(packFile({ packId: 'core', version: coreVersion }), 'core'),
        coreVersion,
      );
    } catch (error) {
      if (error instanceof AppError && error.code === 'pack_missing') {
        throw new AppError('core_missing', { reason: 'dosya yok' });
      }
      throw error;
    }
  }

  /** Ids of the attached packs, least recently used first; `core` is not among them. */
  get attachedPacks(): string[] {
    return this.#attached.openPacks;
  }

  /**
   * Runs `query` while the packs stay attached. `schemas` are their schema names in the order of `packs`; `core` is
   * always there as `main`. Queries that need more than MAX_ATTACHED packs work in groups. Do not nest calls.
   */
  use<R>(
    packs: readonly PackRef[],
    query: (sql: SqlExecutor, schemas: string[]) => Promise<R>,
  ): Promise<R> {
    return this.#attached.use(packs, (schemas) => query(this.sql, schemas));
  }

  async close(): Promise<void> {
    try {
      await this.#attached.closeAll();
    } finally {
      await this.#db.closeAsync();
    }
  }
}
