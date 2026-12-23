// Import of the core that comes with the app (Mobil mimari 6.2; K-56 item 7). The asset is copied by hand and not by
// SQLiteProvider, which knows neither a path per version nor a digest check.
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { Flavor } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { validatePack } from '@/packs/validate';
import { compareVersions } from '@/packs/version';
import type { EmbeddedCoreInfo } from './core-asset';
import { installedPackRow, type DeviceDb } from './device';
import { installedPack } from './device/schema';
import { packDir, packFile, packRelativePath, tmpDir } from './paths';

export interface EmbeddedCore {
  info: EmbeddedCoreInfo;
  /** Asset number of the database file. */
  module: number;
}

async function copyAsset(module: number, target: File): Promise<void> {
  const asset = await Asset.fromModule(module).downloadAsync();
  if (asset.localUri === null) throw new AppError('core_missing', { reason: 'varlik okunamadi' });
  if (target.exists) target.delete();
  await new File(asset.localUri).copy(target);
}

/**
 * Makes sure that packs/ holds a core and returns its version. A core that was downloaded and is newer than the
 * embedded one stays; anything else is replaced when the app brings another core.
 */
export async function importEmbeddedCore(
  db: DeviceDb,
  { info, module }: EmbeddedCore,
  app: { flavor: Flavor; version: string },
): Promise<string> {
  if (info.fixture && app.flavor !== 'dev') {
    throw new AppError('core_missing', { reason: 'yer tutucu' });
  }
  const row = installedPackRow(db, 'core');
  if (row?.state === 'active') {
    const file = packFile({ packId: 'core', version: row.version });
    const intact = file.exists && file.size === row.sizeBytes;
    const newer = row.source === 'download' && compareVersions(row.version, info.version) > 0;
    if (intact && (newer || (row.version === info.version && row.sha256 === info.sha256))) {
      return row.version;
    }
  }

  const ref = { packId: 'core', version: info.version };
  const part = new File(tmpDir(), 'core-gomulu.part');
  try {
    await copyAsset(module, part);
    // The digest first: a file that is not the published one is never opened.
    const actual = part.size === info.size_bytes ? await part.digest('SHA-256') : '';
    if (actual !== info.sha256) throw new AppError('core_missing', { reason: 'ozet tutmadi' });
    const result = await validatePack(part, ref, app);
    if (!result.ok) throw new AppError('core_missing', { reason: result.detail });

    // A folder without a matching row is a half-finished import, or the same version with other content (dev).
    const target = packDir(ref);
    if (target.exists) target.delete();
    target.create({ intermediates: true });
    await part.move(packFile(ref));
  } catch (error) {
    if (part.exists) part.delete();
    throw error;
  }

  const values = {
    kind: 'core' as const,
    version: info.version,
    sha256: info.sha256,
    sizeBytes: info.size_bytes,
    diskBytes: info.size_bytes,
    minAppVersion: null,
    dependsOn: '[]',
    path: packRelativePath(ref),
    source: 'embedded' as const,
    state: 'active' as const,
    stateReason: null,
    pinned: true,
    installedAt: Date.now(),
  };
  db.insert(installedPack)
    .values({ packId: 'core', ...values })
    .onConflictDoUpdate({ target: installedPack.packId, set: values })
    .run();
  return info.version;
}
