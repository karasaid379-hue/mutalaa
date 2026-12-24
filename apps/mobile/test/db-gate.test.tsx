// Tests for the real DbGate and the database sessions (A23.3), over real databases of node:sqlite. The tests of the
// screens replace the gate (router-setup.ts).
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react-native';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Component, type ReactNode } from 'react';
import { Text } from 'react-native';

import type { EmbeddedCoreInfo } from '../src/db/core-asset';
import { DbGate, useDatabases } from '../src/db/DbGate';
import type { Databases } from '../src/db/open';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { openConnections } from './support/expo-sqlite';
import { buildPack } from './support/packs';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));
jest.mock('../src/lib/env', () => ({ flavor: 'dev' }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));
const mockHide = jest.fn();
jest.mock('expo-splash-screen', () => ({ hide: () => mockHide() }));
const mockCapture = jest.fn();
jest.mock('../src/lib/telemetry', () => ({
  captureError: (...report: unknown[]) => mockCapture(...report),
}));
let mockAsset: { path: string; gate: Promise<void> };
jest.mock('expo-asset', () => ({
  Asset: {
    fromModule: () => ({
      downloadAsync: async () => {
        await mockAsset.gate;
        return { localUri: mockAsset.path };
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

let root: string;
let idle: (() => void)[];
const seen: Databases[] = [];

beforeEach(() => {
  root = newDocumentRoot();
  const built = buildPack(join(root, 'varlik.db'), { packId: 'core', version: '2026.12.1' });
  mockAsset = { path: built.path, gate: Promise.resolve() };
  mockInfo = {
    version: '2026.12.1',
    sha256: built.sha256,
    size_bytes: built.size_bytes,
    manifest_generated_at: '2026-12-01T00:00:00Z',
    manifest_digest: '0'.repeat(64),
    fixture: false,
  };
  seen.length = 0;
  mockHide.mockClear();
  mockCapture.mockClear();
  idle = [];
  globalThis.requestIdleCallback = ((task: () => void) =>
    idle.push(task)) as unknown as typeof requestIdleCallback;
  globalThis.cancelIdleCallback = () => {};
});
afterEach(() => {
  jest.restoreAllMocks();
});
afterAll(removeDocumentRoots);

function Child() {
  seen.push(useDatabases());
  return <Text testID="icerik">Deneme</Text>;
}

class Boundary extends Component<{ children: ReactNode }, { code: string | null }> {
  override state = { code: null };
  static getDerivedStateFromError = (error: { code?: string }) => ({ code: error.code ?? '?' });
  override render() {
    return this.state.code ? <Text testID="hata">{this.state.code}</Text> : this.props.children;
  }
}

const gate = (
  <Boundary>
    <DbGate>
      <Child />
    </DbGate>
  </Boundary>
);

/** Holds the import of the core until the returned function is called. */
function holdImport(): () => void {
  let release!: () => void;
  mockAsset.gate = new Promise((resolve) => (release = resolve));
  return release;
}

describe('DbGate', () => {
  it('draws nothing and keeps the splash screen until the databases are open', async () => {
    const release = holdImport();
    await render(gate);
    await waitFor(() => expect(openConnections()).toHaveLength(2)); // user.db and device.db
    expect(screen.toJSON()).toBeNull();
    expect(mockHide).not.toHaveBeenCalled();

    release();
    await screen.findByTestId('icerik');
    expect(mockHide).toHaveBeenCalledTimes(1);
    expect(seen.at(-1)?.content.attachedPacks).toEqual([]);
    await screen.unmount();
    await waitFor(() => expect(openConnections()).toEqual([]));
  });

  it('closes everything when it goes away, and opens it again after that', async () => {
    await render(gate);
    await screen.findByTestId('icerik');
    expect(openConnections()).toHaveLength(3);
    await screen.unmount();

    await render(gate);
    await screen.findByTestId('icerik');
    // The first set is closed: nothing is open twice.
    expect(openConnections()).toHaveLength(3);
    await screen.unmount();
    await waitFor(() => expect(openConnections()).toEqual([]));
  });

  it('closes what is still being opened when it goes away', async () => {
    const release = holdImport();
    await render(gate);
    await waitFor(() => expect(openConnections()).toHaveLength(2));
    await screen.unmount();
    release();
    await waitFor(() => expect(openConnections()).toEqual([]));
    expect(mockHide).not.toHaveBeenCalled();
  });

  it('hands an error to the boundary, and leaves nothing open', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockInfo.sha256 = 'f'.repeat(64);
    await render(gate);
    expect(await screen.findByTestId('hata')).toHaveTextContent('core_missing');
    expect(openConnections()).toEqual([]);
    expect(mockHide).not.toHaveBeenCalled(); // the root error screen does it
    await screen.unmount();
  });

  it('reconciles the packs when the app is idle, and survives an error there', async () => {
    const orphan = join(root, 'mutalaa', 'packs', 'test-kucuk', '2026.1.0');
    mkdirSync(orphan, { recursive: true });
    await render(gate);
    await screen.findByTestId('icerik');
    const { packsDir } = jest.requireActual<typeof import('../src/db/paths')>('../src/db/paths');
    const names = () =>
      packsDir()
        .list()
        .map(({ name }) => name);
    expect(names().sort()).toEqual(['core', 'test-kucuk']);
    idle.at(-1)!();
    expect(names()).toEqual(['core']);

    const { Directory } = jest.requireActual<typeof import('./support/expo-file-system')>(
      './support/expo-file-system',
    );
    jest.spyOn(Directory.prototype, 'list').mockImplementation(() => {
      throw new Error('Deneme hatasi');
    });
    expect(idle.at(-1)).not.toThrow();
    expect(mockCapture).toHaveBeenCalledWith(expect.any(Error), { errorKind: 'uzlastirma' });
    await screen.unmount();
    await waitFor(() => expect(openConnections()).toEqual([]));
  });
});
