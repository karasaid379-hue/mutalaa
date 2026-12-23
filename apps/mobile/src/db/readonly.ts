// Pack files are opened here and nowhere else: SQLite creates a missing file, so the file is checked first.
import type { SqlExecutor, SqlValue } from '@mutalaa/reader-core';
import type { File } from 'expo-file-system';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { AppError } from '@/lib/errors';
import { nativePath } from './paths';

/** Throws unless the file exists, is not empty and has the expected size (when one is given). */
export function assertPackFile(file: File, packId: string, sizeBytes?: number): void {
  if (!file.exists || file.size === 0) throw new AppError('pack_missing', { packId });
  if (sizeBytes !== undefined && file.size !== sizeBytes) {
    throw new AppError('integrity', {
      packId,
      expected: String(sizeBytes),
      actual: String(file.size),
    });
  }
}

/**
 * Turns writing off for the connection and reads the value back. This stops the app from writing; it does not make
 * the file read-only (K-56 item 2).
 */
export async function blockWrites(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA query_only = ON;');
  const row = await db.getFirstAsync<{ query_only: number }>('PRAGMA query_only;');
  if (row?.query_only !== 1) throw new AppError('db', { op: 'query_only' });
}

/**
 * Opens a pack file on a connection of its own. `prepare` runs before writing is turned off (temporary tables).
 */
export async function openPackFile(
  file: File,
  packId: string,
  prepare?: (db: SQLiteDatabase) => Promise<void>,
): Promise<SQLiteDatabase> {
  assertPackFile(file, packId);
  const db = await openDatabaseAsync(
    file.name,
    { useNewConnection: true },
    nativePath(file.parentDirectory),
  );
  try {
    await prepare?.(db);
    await blockWrites(db);
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

/** The SQL interface that packages/reader-core queries run on. */
export function executorOf(db: SQLiteDatabase): SqlExecutor {
  return {
    all: <Row extends object>(sql: string, params: readonly SqlValue[] = []) =>
      db.getAllAsync<Row>(sql, [...params]),
    get: <Row extends object>(sql: string, params: readonly SqlValue[] = []) =>
      db.getFirstAsync<Row>(sql, [...params]),
  };
}
