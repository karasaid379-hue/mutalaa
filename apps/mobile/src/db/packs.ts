// Mushaf and audio packs (Mobil mimari 6.3): no search and no join reads them, so each has a connection of its own
// and takes no place on the content connection. A26 and A27 use them.
import type { SqlExecutor } from '@mutalaa/reader-core';
import type { SQLiteDatabase } from 'expo-sqlite';
import { LeasePool } from './lease-pool';
import { packFile, type PackRef } from './paths';
import { executorOf, openPackFile } from './readonly';

const MAX_OPEN = 3;

export class PackConnections {
  readonly #open = new LeasePool<SQLiteDatabase>({
    max: MAX_OPEN,
    open: (ref) => openPackFile(packFile(ref), ref.packId),
    close: (db) => db.closeAsync(),
  });

  get openPacks(): string[] {
    return this.#open.openPacks;
  }

  use<R>(pack: PackRef, query: (sql: SqlExecutor) => Promise<R>): Promise<R> {
    return this.#open.use([pack], ([db]) => query(executorOf(db as SQLiteDatabase)));
  }

  close(): Promise<void> {
    return this.#open.closeAll();
  }
}
