// device.db: installed packs, downloads and audio files of this device (Depolama yoneticisi 2).
import { eq } from 'drizzle-orm';
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import * as schema from './device/schema';
import { applyMigrations } from './migrate';
import migrations from './migrations/device/migrations';
import { dbDir, nativePath } from './paths';

export type DeviceDb = ExpoSQLiteDatabase<typeof schema> & { $client: SQLiteDatabase };
export type InstalledPack = typeof schema.installedPack.$inferSelect;

export async function openDeviceDb(): Promise<DeviceDb> {
  const client = openDatabaseSync('device.db', {}, nativePath(dbDir()));
  try {
    client.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const db = drizzle(client, { schema });
    await applyMigrations(db, migrations, 'device');
    return db;
  } catch (error) {
    client.closeSync();
    throw error;
  }
}

export function installedPackRow(db: DeviceDb, packId: string): InstalledPack | undefined {
  return db
    .select()
    .from(schema.installedPack)
    .where(eq(schema.installedPack.packId, packId))
    .get();
}
