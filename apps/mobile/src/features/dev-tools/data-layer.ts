// What the "Veri katmani" screen shows about the open databases (A23.6).
import * as Application from 'expo-application';
import { getRandomBytes, getRandomValues } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { embeddedCoreInfo } from '@/db/core-asset';
import { installedPackRow } from '@/db/device';
import deviceMigrations from '@/db/migrations/device/migrations';
import userMigrations from '@/db/migrations/user/migrations';
import type { Databases } from '@/db/open';
import { flavor } from '@/lib/env';
import { isOnline, type NetworkState } from '@/lib/network';

import type { DeviceCheckResult } from './device-test';
import type { CheckResult } from './native-checks';
import { texts } from './texts';

export interface DataLayerInfo {
  core: { version: string; sha256: string; source: string; installedAt: string } | null;
  /** The synthetic core is in this bundle. */
  fixture: boolean;
  migrations: { user: string; device: string };
  attached: number;
  sqlite: string;
}

/** "0000_init (1/1)": the last migration of this app, and how many of its migrations the database has. */
async function migrationState(
  db: SQLiteDatabase,
  entries: readonly { tag: string }[],
): Promise<string> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT count(*) AS n FROM __drizzle_migrations',
  );
  return `${entries.at(-1)?.tag ?? '-'} (${row?.n ?? 0}/${entries.length})`;
}

export async function readDataLayer({ user, device, content }: Databases): Promise<DataLayerInfo> {
  const core = installedPackRow(device, 'core');
  const schemas = await content.sql.all<{ name: string }>('PRAGMA database_list');
  const sqlite = await content.sql.get<{ surum: string }>('SELECT sqlite_version() AS surum');
  return {
    core: core
      ? {
          version: core.version,
          sha256: core.sha256,
          source: core.source,
          installedAt: new Date(core.installedAt).toISOString(),
        }
      : null,
    fixture: embeddedCoreInfo.fixture,
    migrations: {
      user: await migrationState(user.$client, userMigrations.journal.entries),
      device: await migrationState(device.$client, deviceMigrations.journal.entries),
    },
    attached: schemas.filter(({ name }) => name !== 'main' && name !== 'temp').length,
    sqlite: sqlite?.surum ?? '?',
  };
}

/**
 * The random source of the row ids (K-56 item 6). `getRandomValues` is what write.ts uses; the detail also says
 * whether `getRandomBytes` falls back to Math.random in this bundle, which is why it is not used.
 */
export function checkRandomSource(): CheckResult {
  try {
    const [first, second] = [new Uint8Array(16), new Uint8Array(16)].map((bytes) =>
      getRandomValues(bytes).join(),
    );
    const varies = first !== second;
    const random = Math.random;
    let fallback = false;
    Math.random = () => {
      fallback = true;
      return random();
    };
    try {
      getRandomBytes(1);
    } finally {
      Math.random = random;
    }
    return {
      status: varies ? 'tamam' : 'hata',
      detail: `kullanılan: getRandomValues; kullanılmayan getRandomBytes: ${fallback ? 'Math.random' : 'expo-crypto'}`,
    };
  } catch (error) {
    return { status: 'hata', detail: error instanceof Error ? error.message : String(error) };
  }
}

/** What the app makes of the network state, and the state itself. It is empty until it has been read. */
export function networkText(state: NetworkState): string {
  const t = texts.veri;
  const answer = (value?: boolean) =>
    value === undefined ? t.bilinmiyor : value ? t.evet : t.hayir;
  if (state.isConnected === undefined) return t.bilinmiyor;
  const online = isOnline(state) ? t.cevrimici : t.cevrimdisi;
  return `${online}; ${state.type ?? '?'}, ${t.bagli}: ${answer(state.isConnected)}, ${t.internet}: ${answer(state.isInternetReachable)}`;
}

/** The report that is copied for İ-32. It holds nothing about the user. */
export function deviceReport(info: DataLayerInfo, checks: readonly DeviceCheckResult[]): string {
  return JSON.stringify(
    {
      rapor: 'cihaz-sinamasi',
      surum: 1,
      zaman: new Date().toISOString(),
      platform: `${Platform.OS} ${Platform.Version}`,
      uygulama: { surum: Application.nativeApplicationVersion, tur: flavor },
      veri: info,
      rastgeleKaynak: checkRandomSource(),
      sonuc: checks.every(({ status }) => status === 'tamam') ? 'tamam' : 'hata',
      denetimler: checks,
    },
    null,
    2,
  );
}
