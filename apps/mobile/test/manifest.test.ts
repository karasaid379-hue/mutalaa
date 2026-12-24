// Tests for src/packs/manifest.ts (A23.4): ETag, the last good copy and the base of the replay check.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { Flavor } from '../src/lib/env';
import { signManifest, TEST_KEY, unsignedManifest, type Json } from './support/manifests';

const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mockStore.get(key),
    set: (key: string, value: string) => mockStore.set(key, value),
    remove: (key: string) => mockStore.delete(key),
  }),
}));
const mockEnv: { flavor: Flavor; manifestUrl: string | null } = {
  flavor: 'dev',
  manifestUrl: null,
};
jest.mock('../src/lib/env', () => mockEnv);
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
  getNetworkStateAsync: async () => ({ isConnected: true }),
}));
const mockCapture = jest.fn();
jest.mock('../src/lib/telemetry', () => ({
  captureError: (...report: unknown[]) => mockCapture(...report),
}));
const mockCore = { manifest_generated_at: '2026-01-01T00:00:00Z', manifest_digest: '0'.repeat(64) };
jest.mock('../src/db/core-asset', () => ({ embeddedCoreInfo: mockCore }));
jest.mock('../src/packs/keys.json', () => {
  const { TEST_KEY: key } =
    jest.requireActual<typeof import('./support/manifests')>('./support/manifests');
  return { dev: [key], internal: [key], public: [] };
});

type ManifestModule = typeof import('../src/packs/manifest');
type StoreModule = typeof import('../src/packs/last-manifest');
const load = () => jest.requireActual<ManifestModule>('../src/packs/manifest');
const { readLastManifest } = jest.requireActual<StoreModule>('../src/packs/last-manifest');

const URL_ = 'http://ornek.invalid/dev/manifest.json';
const request = jest.fn<typeof fetch>();
const answer = (status: number, body?: unknown, etag?: string) =>
  request.mockResolvedValueOnce(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: etag === undefined ? {} : { etag },
    }),
  );
const at = (generated_at: string, changes: Json = {}) =>
  signManifest(unsignedManifest({ generated_at, ...changes }));

beforeEach(() => {
  mockStore.clear();
  mockEnv.flavor = 'dev';
  mockEnv.manifestUrl = URL_;
  request.mockReset();
  mockCapture.mockReset();
  globalThis.fetch = request as typeof fetch;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('fetchManifest', () => {
  it('keeps a good manifest and asks with its ETag the next time', async () => {
    answer(200, at('2026-12-01T00:00:00Z'), '"e1"');
    const manifest = await load().fetchManifest();
    expect(readLastManifest()).toMatchObject({ manifest, etag: '"e1"' });

    answer(304);
    expect(await load().fetchManifest()).toEqual(manifest);
    expect(request.mock.calls.map(([, init]) => init?.headers)).toEqual([
      {},
      { 'If-None-Match': '"e1"' },
    ]);
  });

  it.each<[string, () => Json, string]>([
    ['unsigned', () => unsignedManifest({ generated_at: '2026-12-02T00:00:00Z' }), 'imzasiz'],
    ['changed', () => ({ ...at('2026-12-02T00:00:00Z'), release: '2026.12.9' }), 'imza_gecersiz'],
    ['older', () => at('2026-11-30T00:00:00Z'), 'eski'],
    ['different at the same time', () => at('2026-12-01T00:00:00Z', { a: 1 }), 'cakisma'],
  ])('rejects a manifest that is %s and keeps the last good one', async (_name, make, reason) => {
    answer(200, at('2026-12-01T00:00:00Z'), '"e1"');
    await load().fetchManifest();
    const before = readLastManifest();
    answer(200, make(), '"e2"');
    await expect(load().fetchManifest()).rejects.toMatchObject({
      code: 'manifest_invalid',
      detail: { reason },
    });
    expect(readLastManifest()).toEqual(before);
    expect(mockCapture.mock.calls).toEqual([
      [expect.objectContaining({ code: 'manifest_invalid' }), { errorKind: 'manifest' }],
    ]);
  });

  it('does not ask again at once after a rejection, unlike after a lost connection', () => {
    const { retry } = load().manifestQuery;
    if (typeof retry !== 'function') throw new Error('retry');
    const { AppError } =
      jest.requireActual<typeof import('../src/lib/errors')>('../src/lib/errors');
    expect(retry(0, new AppError('manifest_invalid', { reason: 'eski' }))).toBe(false);
    expect([0, 1, 2].map((failures) => retry(failures, new AppError('offline')))).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('measures the first manifest against the one of the embedded core', async () => {
    answer(200, at('2025-12-31T23:59:59Z'));
    await expect(load().fetchManifest()).rejects.toMatchObject({ detail: { reason: 'eski' } });
    expect(readLastManifest()).toBeNull();
  });

  it('uses the embedded core when an app update brought a newer one', async () => {
    answer(200, at('2025-12-31T00:00:00Z'));
    mockCore.manifest_generated_at = '2025-01-01T00:00:00Z';
    await load().fetchManifest();
    mockCore.manifest_generated_at = '2026-01-01T00:00:00Z';
    answer(200, at('2025-12-31T12:00:00Z'));
    await expect(load().fetchManifest()).rejects.toMatchObject({ detail: { reason: 'eski' } });
  });

  it('forgets a stored manifest, and its ETag, that is older than the embedded core', async () => {
    const before = mockCore.manifest_generated_at;
    answer(200, at('2026-12-01T00:00:00Z'), '"e1"');
    await load().fetchManifest();
    try {
      mockCore.manifest_generated_at = '2026-12-02T00:00:00Z'; // an app update
      expect(readLastManifest()).toBeNull();
      answer(200, at('2026-12-03T00:00:00Z'), '"e2"');
      await load().fetchManifest();
      // Without the ETag of the old manifest a server cannot answer "304, the old one is still right".
      expect(request.mock.calls.at(-1)?.[1]?.headers).toEqual({});
      expect(readLastManifest()).toMatchObject({ etag: '"e2"' });
    } finally {
      mockCore.manifest_generated_at = before;
    }
  });

  it('keeps a stored manifest of the same time as the embedded core only when it is the same one', async () => {
    const before = { ...mockCore };
    answer(200, at('2026-12-01T00:00:00Z'), '"e1"');
    await load().fetchManifest();
    const { digest } = readLastManifest()!;
    try {
      Object.assign(mockCore, {
        manifest_generated_at: '2026-12-01T00:00:00Z',
        manifest_digest: digest,
      });
      expect(readLastManifest()).toMatchObject({ digest });
      mockCore.manifest_digest = 'f'.repeat(64);
      expect(readLastManifest()).toBeNull();
    } finally {
      Object.assign(mockCore, before);
    }
  });

  it('throws HTTP errors and a lost connection', async () => {
    answer(404);
    await expect(load().fetchManifest()).rejects.toMatchObject({
      code: 'http',
      detail: { status: 404 },
    });
    request.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(load().fetchManifest()).rejects.toMatchObject({ code: 'offline' });
  });

  it('asks over https only outside dev', async () => {
    mockEnv.flavor = 'internal';
    await expect(load().fetchManifest()).rejects.toThrow('https');
    expect(request).not.toHaveBeenCalled();
  });

  it('is tested with a key that the app does not hold', () => {
    const real = jest.requireActual<Record<string, { kid: string }[]>>('../src/packs/keys.json');
    expect(Object.values(real).flat()).not.toContainEqual(TEST_KEY);
  });
});
