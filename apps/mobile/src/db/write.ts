// The only way to write a synced user.db row (K-56 item 6). The row and the clock (sync_state.hlc_last) change in one
// synchronous transaction, so an error leaves both as they were and two writes never share a clock value.
import {
  SYNC_STATE_KEYS,
  syncedTables,
  syncState,
  type syncColumns,
  type SyncedTableName,
} from '@mutalaa/content-schema/user';
import { nodeOfDevice, parseHlc, tick } from '@mutalaa/reader-core';
import { and, eq, isNull } from 'drizzle-orm';
import { getRandomValues, randomUUID } from 'expo-crypto';
import { v7 as uuidv7 } from 'uuid';
import type { UserDb } from './user';

type SyncColumn = keyof ReturnType<typeof syncColumns>;
type InsertRow<N extends SyncedTableName> = (typeof syncedTables)[N]['$inferInsert'];

/** Columns of a new row; the sync columns are filled here. */
export type NewRow<N extends SyncedTableName> = Omit<InsertRow<N>, SyncColumn>;

export interface UserWriter {
  /** Adds a row and returns its id. */
  insert<N extends SyncedTableName>(table: N, row: NewRow<N>): string;
  /** Changes a living row; false when there is none with this id. */
  update<N extends SyncedTableName>(table: N, id: string, changes: Partial<NewRow<N>>): boolean;
  /** Soft delete; false when the row does not exist or is already deleted. */
  remove(table: SyncedTableName, id: string): boolean;
}

type Tx = Parameters<Parameters<UserDb['transaction']>[0]>[0];

function readState(db: UserDb | Tx, key: string): string | null {
  return db.select().from(syncState).where(eq(syncState.key, key)).get()?.value ?? null;
}

function writeState(db: UserDb | Tx, key: string, value: string): void {
  db.insert(syncState)
    .values({ key, value })
    .onConflictDoUpdate({ target: syncState.key, set: { value } })
    .run();
}

/**
 * Id of this device (UUIDv4); made at the first start. The backup file (A30) names the device that wrote it, but a
 * device that restores the file keeps an id of its own.
 */
export function ensureDeviceId(db: UserDb): string {
  return db.transaction(
    (tx) => {
      const known = readState(tx, SYNC_STATE_KEYS.deviceId);
      if (known !== null) return known;
      const id = randomUUID().toLowerCase();
      writeState(tx, SYNC_STATE_KEYS.deviceId, id);
      return id;
    },
    { behavior: 'immediate' },
  );
}

// getRandomValues, not getRandomBytes: the latter can fall back to Math.random in a development bundle.
const newId = () => uuidv7({ random: getRandomValues(new Uint8Array(16)) });

/**
 * Runs `task` in one transaction; every change in it gets a clock value of its own. `task` must be synchronous: the
 * transaction ends when it returns, so a promise is an error and a later call of the writer too.
 */
export function writeUser<R>(
  db: UserDb,
  task: (writer: UserWriter) => R,
  now: () => number = Date.now,
): R {
  return db.transaction(
    (tx) => {
      const deviceId = readState(tx, SYNC_STATE_KEYS.deviceId);
      if (deviceId === null) throw new Error('Cihaz kimligi yok; once ensureDeviceId cagrilir.');
      const node = nodeOfDevice(deviceId);
      let ended = false;

      /** The columns that every change sets; `base_version` is not among them. */
      const stamp = () => {
        if (ended) throw new Error('writeUser islemi bitti; yazma gorevi eszamanli olmali.');
        const hlc = tick(readState(tx, SYNC_STATE_KEYS.hlcLast), now(), node);
        writeState(tx, SYNC_STATE_KEYS.hlcLast, hlc);
        return { hlc, updatedAt: parseHlc(hlc).ms, deviceId };
      };
      const change = (name: SyncedTableName, id: string, values: Record<string, unknown>) => {
        // The tables share the sync columns; Drizzle cannot type a union of tables.
        const table = syncedTables[name] as (typeof syncedTables)['note'];
        const { changes } = tx
          .update(table)
          .set(values)
          .where(and(eq(table.id, id), isNull(table.deletedAt)))
          .run();
        return changes > 0;
      };

      const writer: UserWriter = {
        insert(name, row) {
          const table = syncedTables[name] as (typeof syncedTables)['note'];
          const id = newId();
          const values = { ...row, id, ...stamp(), deletedAt: null, baseVersion: 0 };
          tx.insert(table)
            .values(values as unknown as InsertRow<'note'>)
            .run();
          return id;
        },
        update: (name, id, changes) => change(name, id, { ...changes, ...stamp() }),
        remove(name, id) {
          const columns = stamp();
          return change(name, id, { ...columns, deletedAt: columns.updatedAt });
        },
      };
      let result: R;
      try {
        result = task(writer);
      } finally {
        ended = true;
      }
      if (typeof (result as PromiseLike<unknown> | null)?.then === 'function') {
        Promise.resolve(result).catch(() => undefined); // the error below says what is wrong
        throw new Error('writeUser gorevi Promise dondurdu; eszamanli olmali.');
      }
      return result;
    },
    { behavior: 'immediate' },
  );
}
