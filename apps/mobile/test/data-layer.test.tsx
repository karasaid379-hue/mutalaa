// Tests for the "Veri katmani" screen and the device test (A23.6). The databases are real ones of node:sqlite; the
// answers of the SQLite build of a phone come from İ-32.
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { mockEnv, mockGate } from './router-setup';

import type { EmbeddedCoreInfo } from '../src/db/core-asset';
import { ContentDb } from '../src/db/content';
import { openDeviceDb } from '../src/db/device';
import { installedPack } from '../src/db/device/schema';
import type { Databases } from '../src/db/open';
import { PackConnections } from '../src/db/packs';
import { packFile, packRelativePath, packsDir } from '../src/db/paths';
import { openUserDb } from '../src/db/user';
import { networkText } from '../src/features/dev-tools/data-layer';
import { DEVICE_CHECKS, runDeviceTest } from '../src/features/dev-tools/device-test';
import { texts } from '../src/features/dev-tools/texts';
import { AppError } from '../src/lib/errors';
import { queryClient } from '../src/lib/query';
import { expectReadable } from './readable';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { openConnections, SQLiteDatabase } from './support/expo-sqlite';
import { buildPack } from './support/packs';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
const mockRandomBytes = jest.fn<(count: number) => Uint8Array>();
jest.mock('expo-crypto', () => ({
  ...jest.requireActual<object>('./support/expo-crypto'),
  getRandomBytes: (count: number) => mockRandomBytes(count),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));
const mockCopy = jest.fn<(text: string) => Promise<boolean>>();
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));

const mockInfo: EmbeddedCoreInfo = {
  version: '2026.12.1',
  sha256: 'a'.repeat(64),
  size_bytes: 1,
  manifest_generated_at: '2026-12-01T00:00:00Z',
  manifest_digest: '0'.repeat(64),
  fixture: false,
};
jest.mock('../src/db/core-asset', () => ({
  get embeddedCoreInfo() {
    return mockInfo;
  },
  embeddedCoreModule: 1,
}));

let databases: Databases;
const mockFetchManifest = jest.fn<() => Promise<unknown>>();
jest.mock('../src/packs/manifest', () => ({
  manifestQuery: {
    queryKey: ['manifest', 'dev'],
    queryFn: () => mockFetchManifest(),
    retry: false,
  },
}));

const CORE = { packId: 'core', version: '2026.12.1' };
const manifest = {
  generated_at: '2026-12-02T10:00:00Z',
  packs: [{ pack_id: 'core', version: '2026.12.1' }],
  signature: { alg: 'ed25519', kid: 'dev-2026-1', value: '' },
};

let announce: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibilityWithOptions>;
const said = () => announce.mock.calls.map(([text]) => text);

beforeEach(async () => {
  announce = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => undefined);
  announce.mockClear(); // React Native's Jest setup has made it a mock already, shared by the tests
  mockEnv.flavor = 'dev';
  mockEnv.manifestUrl = 'http://127.0.0.1/manifest.json';
  mockInfo.fixture = false;
  mockCopy.mockReset().mockResolvedValue(true);
  mockRandomBytes.mockReset().mockReturnValue(new Uint8Array(1));
  mockFetchManifest.mockReset().mockResolvedValue(manifest);
  newDocumentRoot();
  const built = buildPack((packFile(CORE) as unknown as { path: string }).path, CORE);
  const device = await openDeviceDb();
  device
    .insert(installedPack)
    .values({
      ...CORE,
      kind: 'core',
      sha256: built.sha256,
      sizeBytes: built.size_bytes,
      diskBytes: built.size_bytes,
      path: packRelativePath(CORE),
      source: 'embedded',
      state: 'active',
      installedAt: Date.UTC(2026, 11, 24, 8, 30),
    })
    .run();
  databases = {
    user: await openUserDb(),
    device,
    content: await ContentDb.open(CORE.version),
    packs: new PackConnections(),
  };
  mockGate.databases = databases;
});

afterEach(async () => {
  jest.restoreAllMocks();
  queryClient.clear();
  await databases.content.close();
  databases.user.$client.closeSync();
  databases.device.$client.closeSync();
  // The device test closes what it opened, also after a failure.
  expect(openConnections()).toEqual([]);
});
afterAll(removeDocumentRoots);

const failedIds = async () =>
  (await runDeviceTest(CORE.version)).filter(({ status }) => status === 'hata').map(({ id }) => id);

describe('device test', () => {
  it('passes the eight checks and leaves no pack behind', async () => {
    const results = await runDeviceTest(CORE.version);
    expect(results.map(({ id, status, detail }) => [id, status, detail])).toEqual([
      ['attach', 'tamam', 'main + 8 paket'],
      ['lru', 'tamam', 'p_test_sinama_9 geldi, p_test_sinama_2 gitti'],
      ['queryOnly', 'tamam', 'query_only = 1'],
      ['attachQueryOnly', 'tamam', 'p_test_sinama_2 geldi'],
      ['detachQueryOnly', 'tamam', expect.stringMatching(/^p_test_sinama_[0-9] gitti$/)],
      ['insert', 'tamam', expect.stringMatching(/readonly/)],
      ['match', 'tamam', 'Deneme paragrafı 1'],
      ['uzunSorgu', 'tamam', expect.stringMatching(/^sorgu [0-9]+ ms, sonra DETACH$/)],
    ]);
    expect(
      packsDir()
        .list()
        .map(({ name }) => name),
    ).toEqual(['core']);
  });

  it('can run again, also over packs that an interrupted run left', async () => {
    const left = { packId: 'test-sinama-3', version: '2026.1.0' };
    buildPack((packFile(left) as unknown as { path: string }).path, { ...CORE });
    expect(await failedIds()).toEqual([]);
    expect(await failedIds()).toEqual([]);
  });

  it('gives a second call during a run the result of that run', async () => {
    const [first, second] = await Promise.all([
      runDeviceTest(CORE.version),
      runDeviceTest(CORE.version),
    ]);
    expect(second).toBe(first);
    expect(first.every(({ status }) => status === 'tamam')).toBe(true);
  });

  it('notices a build that lets a write through', async () => {
    const getAll = SQLiteDatabase.prototype.getAllAsync;
    jest.spyOn(SQLiteDatabase.prototype, 'getAllAsync').mockImplementation(async function (
      this: SQLiteDatabase,
      source,
      ...params
    ) {
      return source.startsWith('INSERT') ? [] : getAll.call(this, source, ...params);
    });
    expect(await failedIds()).toEqual(['insert']);
  });

  it('notices a build that keeps a detached pack', async () => {
    const run = SQLiteDatabase.prototype.runAsync;
    jest.spyOn(SQLiteDatabase.prototype, 'runAsync').mockImplementation(async function (
      this: SQLiteDatabase,
      source,
      ...params
    ) {
      return run.call(this, source.startsWith('DETACH') ? 'SELECT 1' : source, ...params);
    });
    expect(await failedIds()).toEqual(expect.arrayContaining(['lru', 'detachQueryOnly']));
  });

  it('reports the reason for every check when the preparation fails', async () => {
    const results = await runDeviceTest('2026.12.9');
    expect(results).toEqual(
      DEVICE_CHECKS.map((id) => ({ id, status: 'hata', detail: 'core_missing', ms: 0 })),
    );
    expect(
      packsDir()
        .list()
        .map(({ name }) => name),
    ).toEqual(['core']);
  });
});

const open = async () => {
  await renderRouter('./src/app', { initialUrl: '/ayarlar/gelistirici/veri-katmani' });
  await screen.findByTestId('veri-core');
};
const nameOf = (id: string) => screen.getByTestId(id).props.accessibilityLabel as string;

describe('data layer screen', () => {
  it('is linked from the developer screen', async () => {
    const router = await renderRouter('./src/app', { initialUrl: '/ayarlar/gelistirici' });
    await fireEvent.press(screen.getByTestId('veri-katmani-ac'));
    expect(router.getPathname()).toBe('/ayarlar/gelistirici/veri-katmani');
  });

  it('shows the core, the migrations, the manifest, the random source and the network', async () => {
    await open();
    expect(nameOf('veri-core')).toMatch(/^Core paketi: 2026\.12\.1, embedded, [0-9a-f]{12}$/);
    expect(nameOf('veri-core-zamani')).toContain('2026-12-24T08:30:00.000Z');
    expect(nameOf('veri-goc-user')).toBe('user.db göçleri: 0001_live_row_uniqueness (2/2)');
    expect(nameOf('veri-goc-device')).toBe('device.db göçleri: 0000_init (1/1)');
    expect(nameOf('veri-sema')).toBe('Bağlı ek paket sayısı: 0');
    await waitFor(() =>
      expect(nameOf('denetim-manifest')).toBe(
        'Son manifest: tamam, imza geçerli, dev-2026-1, 2026-12-02T10:00:00Z, core 2026.12.1',
      ),
    );
    expect(nameOf('denetim-rastgele')).toBe(
      'Rastgele sayı kaynağı: tamam, kullanılan: getRandomValues; kullanılmayan getRandomBytes: expo-crypto',
    );
    expect(nameOf('veri-ag')).toBe('Ağ durumu: çevrimiçi; WIFI, bağlı: evet, internet: evet');
    expect(screen.queryByTestId('yer-tutucu-uyarisi')).toBeNull();
  });

  it('says that getRandomBytes falls back to Math.random, and puts Math.random back', async () => {
    const random = Math.random;
    mockRandomBytes.mockImplementation((count) =>
      Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
    );
    await open();
    expect(nameOf('denetim-rastgele')).toContain('getRandomBytes: Math.random');
    expect(Math.random).toBe(random);
  });

  it('warns about the synthetic core', async () => {
    mockInfo.fixture = true;
    await open();
    expect(screen.getByTestId('yer-tutucu-uyarisi')).toHaveAccessibleName(texts.veri.yerTutucu);
  });

  it('shows why a manifest was rejected and asks again', async () => {
    mockFetchManifest.mockRejectedValue(
      new AppError('manifest_invalid', { reason: 'imza_gecersiz' }),
    );
    await open();
    await waitFor(() =>
      expect(nameOf('denetim-manifest')).toBe('Son manifest: hata, reddedildi (imza_gecersiz)'),
    );
    expect(announce).not.toHaveBeenCalled(); // only the button asks for an announcement
    mockFetchManifest.mockResolvedValue(manifest);
    await fireEvent.press(screen.getByTestId('manifest-denetle'));
    await waitFor(() => expect(nameOf('denetim-manifest')).toContain(': tamam, imza geçerli'));
    expect(said()).toEqual([expect.stringMatching(/^Son manifest: tamam, imza geçerli/)]);
  });

  it('does not call a rejected manifest good while it asks again', async () => {
    await open();
    await waitFor(() => expect(nameOf('denetim-manifest')).toContain(': tamam'));
    mockFetchManifest.mockRejectedValue(new AppError('http', { status: 503, url: '' }));
    await fireEvent.press(screen.getByTestId('manifest-denetle'));
    const kept = 'son geçerli: 2026-12-02T10:00:00Z';
    await waitFor(() =>
      expect(nameOf('denetim-manifest')).toBe(
        `Son manifest: hata, sunucu hatası (http 503); ${kept}`,
      ),
    );

    let answer!: (value: unknown) => void;
    mockFetchManifest.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await fireEvent.press(screen.getByTestId('manifest-denetle'));
    await waitFor(() =>
      expect(nameOf('denetim-manifest')).toBe(`Son manifest: bekliyor, denetleniyor; ${kept}`),
    );
    answer(manifest);
    await waitFor(() => expect(nameOf('denetim-manifest')).toContain(': tamam'));
  });

  it('says that the manifest could not be checked offline, next to the last good one', async () => {
    await open();
    await waitFor(() => expect(nameOf('denetim-manifest')).toContain(': tamam'));
    onlineManager.setOnline(false);
    try {
      await fireEvent.press(screen.getByTestId('manifest-denetle'));
      const line =
        'Son manifest: hata, çevrimdışı, denetlenemedi; son geçerli: 2026-12-02T10:00:00Z';
      await waitFor(() => expect(nameOf('denetim-manifest')).toBe(line));
      expect(said()).toEqual([line]);
    } finally {
      onlineManager.setOnline(true);
    }
    await waitFor(() => expect(nameOf('denetim-manifest')).toContain(': tamam'));
  });

  it('does not call an unread network state offline', () => {
    expect(networkText({})).toBe('bilinmiyor');
    expect(
      networkText({ isConnected: true, isInternetReachable: false, type: 'WIFI' as never }),
    ).toBe('çevrimdışı; WIFI, bağlı: evet, internet: hayır');
  });

  it('runs the device test and copies its report', async () => {
    await open();
    expect(screen.queryByTestId('rapor-kopyala')).toBeNull();
    await fireEvent.press(screen.getByTestId('sinama-calistir'));
    await waitFor(
      () =>
        expect(screen.getByTestId('sinama-durumu')).toHaveTextContent(
          'Sınama bitti: 8 tamam, 0 hata.',
        ),
      { timeout: 20_000 },
    );
    expect(said()).toEqual(['Sınama bitti: 8 tamam, 0 hata.']);
    expect(nameOf('denetim-attach')).toBe(`${texts.veri.denetim.attach}: tamam, main + 8 paket`);

    await fireEvent.press(screen.getByTestId('rapor-kopyala'));
    await waitFor(() =>
      expect(screen.getByTestId('rapor-durumu')).toHaveTextContent(texts.veri.kopyalandi),
    );
    expect(said().at(-1)).toBe(texts.veri.kopyalandi);
    const report = JSON.parse(mockCopy.mock.calls[0]![0]) as Record<string, unknown>;
    expect(report).toMatchObject({
      rapor: 'cihaz-sinamasi',
      sonuc: 'tamam',
      uygulama: { surum: '1.0.0', tur: 'dev' },
      veri: { fixture: false, core: { version: '2026.12.1' } },
    });
    expect(report.denetimler).toHaveLength(DEVICE_CHECKS.length);
  }, 30_000);

  it('says so when the report cannot be copied', async () => {
    mockCopy.mockRejectedValue(new Error('pano'));
    await open();
    await fireEvent.press(screen.getByTestId('sinama-calistir'));
    await fireEvent.press(await screen.findByTestId('rapor-kopyala', {}, { timeout: 20_000 }));
    await waitFor(() =>
      expect(screen.getByTestId('rapor-durumu')).toHaveTextContent(texts.veri.kopyalanamadi),
    );
  }, 30_000);

  it('is readable in the dark appearance', async () => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    try {
      mockInfo.fixture = true;
      await open();
      expectReadable(screen.getByTestId('ekran-veri-katmani'), 'dark');
    } finally {
      jest.mocked(useColorScheme).mockReturnValue('light');
    }
  });

  it('is not reachable in a public build', async () => {
    mockEnv.flavor = 'public';
    const router = await renderRouter('./src/app', {
      initialUrl: '/ayarlar/gelistirici/veri-katmani',
    });
    expect(router.getPathname()).toBe('/ayarlar');
    expect(screen.queryByTestId('ekran-veri-katmani')).toBeNull();
  });
});
