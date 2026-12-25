// user.db: bookmarks, notes and the other user data (Kullanici verisi ve senkron 2). Rows are written with write.ts.
import * as schema from '@mutalaa/content-schema/user';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { applyMigrations } from './migrate';
import migrations from './migrations/user/migrations';
import { dbDir, nativePath } from './paths';
import { ensureDeviceId } from './write';

export type UserDb = ExpoSQLiteDatabase<typeof schema> & { $client: SQLiteDatabase };

export async function openUserDb(): Promise<UserDb> {
  // The change listener feeds the live queries of Drizzle.
  const client = openDatabaseSync('user.db', { enableChangeListener: true }, nativePath(dbDir()));
  try {
    client.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const db = drizzle(client, { schema });
    await applyMigrations(db, migrations, 'user');
    ensureDeviceId(db);
    return db;
  } catch (error) {
    client.closeSync();
    throw error;
  }
}
