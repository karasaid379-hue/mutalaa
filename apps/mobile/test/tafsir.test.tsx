// The tafsir skeleton (A24.6): the head of a section as a pure component, and the states of the screen drawn by the
// real routes with a real device.db. There is no tafsir text here or in the app yet (A37); every name and number is
// made up. The titles use the number of the surah, since the content below has no names.
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import { router as appRouter } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet, Text } from 'react-native';

import { mockGate } from './router-setup';

import { openDeviceDb, type DeviceDb } from '../src/db/device';
import { installedPack } from '../src/db/device/schema';
import type { Databases } from '../src/db/open';
import { TafsirRange } from '../src/features/library/tafsir/TafsirRange';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { queryClient } from '../src/lib/query';
import { writeLastManifest } from '../src/packs/last-manifest';
import type { Manifest } from '../src/packs/manifest-verify';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { databasesOf, noQuran } from './support/quran-core';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));

const APP_DIR = './src/app';
const TITLE = 'Elmalılı · 2. sûre 255';
/** Both stacks draw the same screen. */
const ADDRESSES = ['/oku/tefsir/2/255', '/kutuphane/tefsir/2/255'] as const;

let device: DeviceDb;
const opened: DeviceDb[] = [];

beforeEach(async () => {
  newDocumentRoot();
  device = await openDeviceDb();
  opened.push(device);
  mockGate.databases = { ...databasesOf(noQuran), device } as Databases;
  kvStorage.removeItem(KV_KEYS.manifest);
});

afterEach(() => {
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
const header = (name: string) => screen.getByRole('header', { name });

/** The last accepted manifest of a build, with the tafsir pack in it. */
function offer(flavor: 'dev' | 'public' = 'dev') {
  const manifest = {
    flavor,
    generated_at: '2026-12-01T00:00:00Z',
    packs: [{ pack_id: 'tefsir-elmalili', version: '2026.12.1', size_bytes: 21_400_000 }],
  } as unknown as Manifest;
  writeLastManifest({ manifest, digest: '0'.repeat(64), etag: null });
}

function install(state: 'active' | 'broken') {
  device
    .insert(installedPack)
    .values({
      packId: 'tefsir-elmalili',
      kind: 'tefsir',
      version: '2026.12.1',
      sha256: 'a'.repeat(64),
      sizeBytes: 1,
      diskBytes: 1,
      path: 'tefsir-elmalili/2026.12.1',
      source: 'download',
      state,
      installedAt: 0,
    })
    .run();
}

describe('the head of a section', () => {
  const surahs = new Map([[2, { no: 2, name: 'Deneme B', name_ar: '', ayah_count: 286 }]]);
  const draw = (first: number, last: number, active: number) =>
    render(
      <TafsirRange sure={2} first={first} last={last} active={active} surahs={surahs}>
        <Text testID="govde">Deneme govdesi</Text>
      </TafsirRange>,
    );
  const signs = (testID: string) =>
    screen.getByTestId(testID).queryAll((node) => node.type === 'RNSVGSvgView');

  it('has the title, the range and a chip for each covered ayah', async () => {
    await draw(255, 257, 256);
    expect(header('Elmalılı · Deneme B 255–257')).toBeOnTheScreen();
    expect(screen.getByTestId('tefsir-ayetler')).toHaveTextContent('Âyet 255–257');
    expect(screen.getAllByTestId(/^tefsir-cip-/).map((chip) => chip.props.testID)).toEqual([
      'tefsir-cip-q:2:255',
      'tefsir-cip-q:2:256',
      'tefsir-cip-q:2:257',
    ]);
    expect(screen.getByTestId('govde')).toBeOnTheScreen();
  });

  it('marks the ayah of the reader by more than colour', async () => {
    await draw(255, 257, 256);
    const active = screen.getByTestId('tefsir-cip-q:2:256');
    expect(active).toHaveAccessibleName('256. âyet, etkin âyet');
    expect(active).toBeSelected();
    expect(styleOf('tefsir-cip-q:2:256')).toMatchObject({ borderWidth: 2 });
    expect(signs('tefsir-cip-q:2:256').length).toBeGreaterThan(0);
    for (const testID of ['tefsir-cip-q:2:255', 'tefsir-cip-q:2:257']) {
      expect(screen.getByTestId(testID)).not.toBeSelected();
      expect(styleOf(testID)).toMatchObject({ borderWidth: 1 });
      expect(signs(testID)).toHaveLength(0);
    }
    expect(screen.getByTestId('tefsir-cip-q:2:255')).toHaveAccessibleName('255. âyet');
  });

  it('says one ayah as one', async () => {
    await draw(255, 255, 255);
    expect(header('Elmalılı · Deneme B 255')).toBeOnTheScreen();
    expect(screen.getByTestId('tefsir-ayetler')).toHaveTextContent('Âyet 255');
    expect(screen.getAllByTestId(/^tefsir-cip-/)).toHaveLength(1);
  });
});

describe.each(ADDRESSES)('the tafsir at %s', (address) => {
  it('is being prepared when the build offers no pack', async () => {
    await renderRouter(APP_DIR, { initialUrl: address });
    expect(header(TITLE)).toBeOnTheScreen();
    expect(screen.getByTestId('tefsir-cip-q:2:255')).toBeSelected();
    expect(header('Tefsir hazırlanıyor')).toBeOnTheScreen();
    expect(screen.queryByTestId('tefsir-indir')).toBeNull();
    // "Takip et" comes with the text (A37).
    expect(screen.queryByText('Takip et')).toBeNull();
  });

  it('is not downloaded when the build offers the pack', async () => {
    offer();
    const router = await renderRouter(APP_DIR, { initialUrl: address });
    expect(header('Elmalılı tefsiri indirilmedi')).toBeOnTheScreen();
    expect(screen.getByTestId('tefsir-indir')).toHaveAccessibleName('İndir (21,4 MB)');
    expect(styleOf('tefsir-indir')).toMatchObject({ minHeight: 48, minWidth: 48 });
    await fireEvent.press(screen.getByTestId('tefsir-indir'));
    expect(router.getPathname()).toBe('/ayarlar/depolama');
  });
});

describe('the pack of the tafsir', () => {
  const at = () => renderRouter(APP_DIR, { initialUrl: ADDRESSES[0] });

  it('is not offered for another download once it is installed', async () => {
    offer();
    install('active');
    await at();
    expect(header('Tefsir hazırlanıyor')).toBeOnTheScreen();
    expect(screen.queryByTestId('tefsir-indir')).toBeNull();
  });

  it('is offered again when the installed one is damaged', async () => {
    offer();
    install('broken');
    await at();
    expect(header('Elmalılı tefsiri indirilmedi')).toBeOnTheScreen();
  });

  it('is not taken from the manifest of another build type', async () => {
    offer('public');
    await at();
    expect(header('Tefsir hazırlanıyor')).toBeOnTheScreen();
  });

  it('is asked for again when the screen comes to the front', async () => {
    offer();
    const router = await at();
    await fireEvent.press(screen.getByTestId('tefsir-indir'));
    install('active');
    await fireEvent.press(screen.getByTestId('sekme-oku'));
    expect(router.getPathname()).toBe(ADDRESSES[0]);
    expect(screen.getByTestId('tefsir-hazirlaniyor')).toBeOnTheScreen();
    expect(screen.queryByTestId('tefsir-indirilmedi')).toBeNull();
  });
});

describe('the way to the storage screen', () => {
  const download = () => fireEvent.press(screen.getByTestId('tefsir-indir'));
  const settings = () => fireEvent.press(screen.getByTestId('sekme-ayarlar'));

  beforeEach(() => offer());

  it('is taken back to the tafsir in one step', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: ADDRESSES[0] });
    await download();
    await act(() => appRouter.back());
    expect(router.getPathname()).toBe(ADDRESSES[0]);
  });

  it('does not hide the index of the settings behind their tab', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: ADDRESSES[0] });
    await download();
    await settings();
    expect(router.getPathname()).toBe('/ayarlar');
    expect(screen.getByTestId('ekran-ayarlar')).toBeOnTheScreen();
  });

  it('does not hide it either when the tab is chosen from elsewhere', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: ADDRESSES[0] });
    await download();
    await fireEvent.press(screen.getByTestId('sekme-oku'));
    await settings();
    expect(router.getPathname()).toBe('/ayarlar');
  });

  it('keeps a settings screen that was open with its index', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/ayarlar' });
    await act(() => appRouter.push('/ayarlar/gorunum'));
    await fireEvent.press(screen.getByTestId('sekme-oku'));
    await settings();
    expect(router.getPathname()).toBe('/ayarlar/gorunum');
  });
});

describe('an address of the tafsir that is not there', () => {
  it.each([
    '/oku/tefsir/2/287',
    '/oku/tefsir/115/1',
    '/oku/tefsir/deneme/1',
    '/kutuphane/tefsir/2/0',
  ])('is said so at %s, with a way back to the reader', async (address) => {
    const router = await renderRouter(APP_DIR, { initialUrl: address });
    expect(header('Bu adres bulunamadı')).toBeOnTheScreen();
    expect(screen.queryByTestId('tefsir-aralik')).toBeNull();
    expect(styleOf('adres-okumaya-don')).toMatchObject({ minHeight: 48, minWidth: 48 });
    await fireEvent.press(screen.getByTestId('adres-okumaya-don'));
    expect(router.getPathname()).toBe('/oku');
    expect(screen.getByTestId('ekran-oku')).toBeOnTheScreen();
  });
});

describe('the close button of the tafsir', () => {
  it('goes back to the reader that opened it', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/oku' });
    await act(() => appRouter.push(ADDRESSES[0]));
    const close = screen.getByTestId('tefsir-kapat');
    expect(close).toHaveAccessibleName('Kapat');
    expect(styleOf('tefsir-kapat')).toMatchObject({ minHeight: 48, minWidth: 48 });
    await fireEvent.press(close);
    expect(router.getPathname()).toBe('/oku');
  });

  it.each(ADDRESSES)('opens the reader when %s was opened by its address', async (address) => {
    const router = await renderRouter(APP_DIR, { initialUrl: address });
    await fireEvent.press(screen.getByTestId('tefsir-kapat'));
    expect(router.getPathname()).toBe('/oku');
  });
});
