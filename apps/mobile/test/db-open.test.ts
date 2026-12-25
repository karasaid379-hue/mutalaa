// Tests for the embedded core, the reconciliation and the opening order (A23.3; K-56 item 7).
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { EmbeddedCoreInfo } from '../src/db/core-asset';
import { installedPackRow, openDeviceDb, type DeviceDb } from '../src/db/device';
import { installedPack } from '../src/db/device/schema';
import { importEmbeddedCore } from '../src/db/embedded-core';
import { openDatabases } from '../src/db/open';
import { packFile, packRelativePath, tmpDir, type PackRef } from '../src/db/paths';
import { reconcilePacks } from '../src/db/reconcile';
import type { Flavor } from '../src/lib/env';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { openConnections } from './support/expo-sqlite';
import { buildPack, type PackOptions } from './support/packs';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));
jest.mock('../src/lib/env', () => ({ flavor: 'dev' }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));

let mockAssetPath = '';
let mockCopies = 0;
jest.mock('expo-asset', () => ({
  Asset: {
    fromModule: () => ({
      downloadAsync: async () => {
        mockCopies += 1;
        return { localUri: mockAssetPath };
      },
    }),
  },
}));
let mockInfo: EmbeddedCoreInfo;
jest.mock('../src/db/core-asset', () => ({
  get embeddedCoreInfo() {
    return mockInfo;
  },
  embeddedCoreModule: 1,
}));

const APP = { flavor: 'dev' as Flavor, version: '1.0.0' };
const diskPath = (pack: PackRef) => (packFile(pack) as unknown as { path: string }).path;
const core = (version: string): PackRef => ({ packId: 'core', version });

let root: string;
let device: DeviceDb;

beforeEach(async () => {
  root = newDocumentRoot();
  mockCopies = 0;
  device = await openDeviceDb();
});
afterEach(() => {
  device.$client.closeSync();
  // The data layer has to close what it opened, also after an error.
  expect(openConnections()).toEqual([]);
});
afterAll(removeDocumentRoots);

/** Makes the asset pair of an app build. */
function embed(version: string, pack: PackOptions = {}, info: Partial<EmbeddedCoreInfo> = {}) {
  const built = buildPack(join(root, `varlik-${version}-${Math.random()}.db`), {
    version,
    ...pack,
  });
  mockAssetPath = built.path;
  mockInfo = {
    version,
    sha256: built.sha256,
    size_bytes: built.size_bytes,
    manifest_generated_at: '2026-12-01T00:00:00Z',
    manifest_digest: '0'.repeat(64),
    fixture: false,
    ...info,
  };
  return { info: mockInfo, module: 1 };
}

function addRow(ref: PackRef, sizeBytes: number, values: object = {}) {
  device
    .insert(installedPack)
    .values({
      ...ref,
      kind: 'test',
      sha256: '0'.repeat(64),
      sizeBytes,
      diskBytes: sizeBytes,
      path: packRelativePath(ref),
      source: 'download',
      state: 'active',
      installedAt: 0,
      ...values,
    })
    .run();
}

describe('importEmbeddedCore', () => {
  it('copies, checks and records the core once', async () => {
    const asset = embed('2026.12.1');
    expect(await importEmbeddedCore(device, asset, APP)).toBe('2026.12.1');
    expect(packFile(core('2026.12.1')).exists).toBe(true);
    expect(tmpDir().list()).toEqual([]);
    expect(installedPackRow(device, 'core')).toMatchObject({
      kind: 'core',
      version: '2026.12.1',
      sha256: asset.info.sha256,
      source: 'embedded',
      state: 'active',
      path: 'core/2026.12.1/pack.db',
    });

    await importEmbeddedCore(device, asset, APP);
    expect(mockCopies).toBe(1);
  });

  it('imports the core of a new app version next to the old one', async () => {
    await importEmbeddedCore(device, embed('2026.12.1'), APP);
    expect(await importEmbeddedCore(device, embed('2026.12.2'), APP)).toBe('2026.12.2');
    expect(packFile(core('2026.12.1')).exists).toBe(true);
    reconcilePacks(device);
    expect(packFile(core('2026.12.1')).exists).toBe(false);
    expect(packFile(core('2026.12.2')).exists).toBe(true);
  });

  it('keeps a newer downloaded core, but not a broken or an older one', async () => {
    const newer = core('2027.1.1');
    const { size_bytes } = buildPack(diskPath(newer), newer);
    addRow(newer, size_bytes, { kind: 'core' });
    expect(await importEmbeddedCore(device, embed('2026.12.1'), APP)).toBe('2027.1.1');
    expect(mockCopies).toBe(0);

    packFile(newer).delete();
    expect(await importEmbeddedCore(device, embed('2026.12.1'), APP)).toBe('2026.12.1');
  });

  it('replaces the same version when its content has changed', async () => {
    await importEmbeddedCore(device, embed('2026.12.1'), APP);
    const next = embed('2026.12.1', { units: 9 });
    await importEmbeddedCore(device, next, APP);
    expect(await packFile(core('2026.12.1')).digest('SHA-256' as never)).toBe(next.info.sha256);
  });

  it('finishes an import that stopped between the move and the row', async () => {
    const path = diskPath(core('2026.12.1'));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'yarim');
    await importEmbeddedCore(device, embed('2026.12.1'), APP);
    expect(packFile(core('2026.12.1')).size).toBe(mockInfo.size_bytes);
  });

  it.each<[string, PackOptions, Partial<EmbeddedCoreInfo>, Flavor]>([
    ['another digest', {}, { sha256: 'a'.repeat(64) }, 'dev'],
    ['another size', {}, { size_bytes: 5 }, 'dev'],
    ['a pack of another build type', { flavor: 'public' }, {}, 'dev'],
    ['the placeholder in an internal build', { flavor: 'internal' }, { fixture: true }, 'internal'],
    ['the placeholder in a public build', { flavor: 'public' }, { fixture: true }, 'public'],
  ])('refuses %s and leaves nothing behind', async (_name, pack, info, flavor) => {
    await expect(
      importEmbeddedCore(device, embed('2026.12.1', pack, info), { ...APP, flavor }),
    ).rejects.toMatchObject({ code: 'core_missing' });
    expect(packFile(core('2026.12.1')).exists).toBe(false);
    expect(tmpDir().list()).toEqual([]);
    expect(installedPackRow(device, 'core')).toBeUndefined();
  });

  it('opens the placeholder in a dev build', async () => {
    const asset = embed('2026.12.1', {}, { fixture: true });
    expect(await importEmbeddedCore(device, asset, APP)).toBe('2026.12.1');
  });
});

describe('reconcilePacks', () => {
  it('marks rows without their file and deletes folders without a row', () => {
    const [good, gone, cut, orphan] = ['iyi', 'yok', 'kesik', 'sahipsiz'].map((name): PackRef => ({
      packId: `test-${name}`,
      version: '2026.12.1',
    })) as [PackRef, PackRef, PackRef, PackRef];
    addRow(good, buildPack(diskPath(good), good).size_bytes);
    addRow(gone, 10);
    addRow(cut, buildPack(diskPath(cut), cut).size_bytes + 1);
    buildPack(diskPath(orphan), orphan);

    reconcilePacks(device);
    expect(installedPackRow(device, 'test-iyi')).toMatchObject({ state: 'active' });
    expect(installedPackRow(device, 'test-yok')).toMatchObject({
      state: 'broken',
      stateReason: 'missing_file',
    });
    expect(installedPackRow(device, 'test-kesik')).toMatchObject({
      state: 'broken',
      stateReason: 'integrity',
    });
    expect(packFile(good).exists).toBe(true);
    expect(packFile(orphan).parentDirectory.parentDirectory.exists).toBe(false);
  });
});

describe('openDatabases', () => {
  it('opens the four parts in order', async () => {
    embed('2026.12.1');
    const databases = await openDatabases();
    expect(await databases.content.sql.get('SELECT count(*) AS n FROM unit')).toEqual({ n: 3 });
    expect(databases.content.attachedPacks).toEqual([]);
    await databases.content.close();
    databases.device.$client.closeSync();
    databases.user.$client.closeSync();
  });

  it('closes everything when the core is unusable, so that a retry can work', async () => {
    embed('2026.12.1', {}, { sha256: 'a'.repeat(64) });
    await expect(openDatabases()).rejects.toMatchObject({ code: 'core_missing' });
    embed('2026.12.1');
    const databases = await openDatabases();
    await databases.content.close();
    databases.device.$client.closeSync();
    databases.user.$client.closeSync();
  });
});
