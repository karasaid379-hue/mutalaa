// "Mushaf çizimi" (K-59 items 4, 8 and 10; A26.4): what the setting, the flag of the platform and the line tables of
// `core` make of the reader, with the real routes and a synthetic core.
import { afterAll, afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Dimensions, Platform } from 'react-native';

import { mockEnv, mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import {
  completeLines,
  databasesOf,
  syntheticCore,
  type SyntheticCore,
} from './support/quran-core';
import { layoutOf } from './support/reader-events';
import { keepSharedValues } from './support/shared-values';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));
jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  isLoaded: () => true,
}));
jest.mock('expo-keep-awake', () => ({
  ...jest.requireActual<object>('expo-keep-awake'),
  activateKeepAwakeAsync: async () => {},
  deactivateKeepAwake: async () => {},
}));
const mockCapture = jest.fn<(error: unknown, report: { errorKind: string }) => void>();
jest.mock('../src/lib/telemetry', () => ({
  ...jest.requireActual<object>('../src/lib/telemetry'),
  captureError: (error: unknown, report: { errorKind: string }) => mockCapture(error, report),
}));
const mockFont = jest.fn<() => Promise<string>>();
jest.mock('../src/lib/mushaf-a-font', () => ({
  MUSHAF_A_FAMILY: 'DigitalKhattOldMadina',
  isMushafAFontLoaded: () => false,
  loadMushafAFont: () => mockFont(),
}));

const hidden = { includeHiddenElements: true } as const;
const window = Dimensions.get('window');
const platform = Platform.OS;
const opened: UserDb[] = [];

/** Each state of the tables (A26 "Eski ve yeni core"), made from a whole one. */
const CORES: readonly (readonly [string, string | null, boolean])[] = [
  ['neither table', 'DROP TABLE page_line; DROP TABLE page_layout', false],
  ['only page_line', 'DROP TABLE page_layout', true],
  ['only page_layout', 'DROP TABLE page_line', true],
  ['no row in page_layout', 'DELETE FROM page_layout', true],
  ['another layout', "UPDATE page_layout SET layout = 'deneme'", true],
  ['another font', `UPDATE page_layout SET font_sha256 = '${'0'.repeat(64)}'`, true],
  ['a page with a line too few', 'DELETE FROM page_line WHERE page = 300 AND line = 15', true],
  [
    'a line on another page, with the same total',
    'UPDATE page_line SET page = 1, line = 9 WHERE page = 300 AND line = 15',
    true,
  ],
];

async function use(change: string | null): Promise<SyntheticCore> {
  const core = syntheticCore();
  completeLines(core);
  if (change !== null) core.db.exec(change);
  const user = await openUserDb();
  opened.push(user);
  mockGate.databases = { ...databasesOf(core.sql), user } as Databases;
  return core;
}

beforeEach(() => {
  newDocumentRoot();
  kvStorage.removeItem(KV_KEYS.readingPosition);
  Dimensions.set({ window: { ...window, width: 360, fontScale: 1 } });
  mockEnv.flavor = 'dev';
  mockFont.mockReset().mockResolvedValue('DigitalKhattOldMadina');
  mockCapture.mockReset();
  useReader.setState(useReader.getInitialState());
  useSettings.setState({ ...DEFAULT_SETTINGS, readingLayout: 'mushaf', mushafRender: 'A' });
  jest.spyOn(console, 'info').mockImplementation(() => {});
  keepSharedValues();
});

afterEach(() => {
  Platform.OS = platform;
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
  mockEnv.flavor = 'dev';
});

afterAll(() => {
  Dimensions.set({ window });
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

async function open() {
  await renderRouter('./src/app', { initialUrl: '/oku' });
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(360, 600));
}
async function openSettings() {
  await fireEvent.press(screen.getByTestId('okuma-ayarlari-ac'));
  await screen.findByTestId('alt-sayfa-ayarlar');
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
}
const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID));
const medine = () => screen.findByTestId('besmele-2', hidden);
const flowing = () => screen.findByTestId('akis-q:1:1', hidden);

describe('a whole core', () => {
  it('draws the lines once they are chosen', async () => {
    await use(null);
    await open();
    expect(await medine()).toBeTruthy();
    expect(screen.queryByTestId('akis-q:1:1', hidden)).toBeNull();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('draws the flowing text by default, and asks neither for the tables nor for the font', async () => {
    const core = await use(null);
    const all = jest.spyOn(core.sql, 'all');
    useSettings.setState({ mushafRender: DEFAULT_SETTINGS.mushafRender });
    await open();
    expect(await flowing()).toBeTruthy();
    expect(all.mock.calls.filter(([sql]) => /page_l/.test(sql))).toEqual([]);
    expect(mockFont).not.toHaveBeenCalled();
  });

  it('goes from one drawing to the other in the settings, at the same place', async () => {
    await use(null);
    useSettings.setState({ mushafRender: 'C' });
    await open();
    await flowing();
    await openSettings();
    const before = useReader.getState().place;
    await press('cizim-A');
    expect(useSettings.getState().mushafRender).toBe('A');
    expect(await medine()).toBeTruthy();
    expect(useReader.getState().place).toEqual(before);
    await press('cizim-C');
    expect(await flowing()).toBeTruthy();
  });

  it('has no size of the Arabic letters for the lines, and says what to do instead', async () => {
    await use(null);
    await open();
    await medine();
    await openSettings();
    expect(screen.queryByTestId('arapca-artir')).toBeNull();
    expect(screen.getByTestId('arapca-sabit')).toHaveTextContent(/Akan metin/);
    expect(screen.getByTestId('turkce-artir')).toBeOnTheScreen();
    await press('cizim-C');
    expect(await screen.findByTestId('arapca-artir')).toBeOnTheScreen();
  });

  it('asks nothing in the ayah by ayah form, which has the size', async () => {
    await use(null);
    useSettings.setState({ readingLayout: 'ayet_ayet' });
    await open();
    await openSettings();
    expect(screen.queryByTestId('cizim-A')).toBeNull();
    expect(screen.getByTestId('arapca-artir')).toBeOnTheScreen();
  });

  it('draws the flowing text and says so when the font is broken', async () => {
    await use(null);
    mockFont.mockRejectedValue(new Error('Deneme hatasi'));
    await open();
    expect(await flowing()).toBeTruthy();
    expect(screen.getByTestId('baglanti-uyarisi')).toHaveTextContent(/yazı tipi açılamadı/);
    // The sizes are those of what is drawn, and choosing the lines again asks for the font again.
    await openSettings();
    expect(screen.getByTestId('arapca-artir')).toBeOnTheScreen();
    mockFont.mockResolvedValue('DigitalKhattOldMadina');
    await press('cizim-C');
    await press('cizim-A');
    expect(await medine()).toBeTruthy();
    expect(screen.queryByTestId('arapca-artir')).toBeNull();
  });
});

describe.each(CORES)('a core with %s', (_name, change, reported) => {
  it('closes the lines only: the flowing text is drawn and the choice stays', async () => {
    await use(change);
    await open();
    expect(await flowing()).toBeTruthy();
    expect(screen.queryByTestId('besmele-2', hidden)).toBeNull();
    await openSettings();
    expect(screen.queryByTestId('cizim-A')).toBeNull();
    expect(screen.getByTestId('arapca-artir')).toBeOnTheScreen();
    expect(useSettings.getState().mushafRender).toBe('A');
    const kinds = mockCapture.mock.calls.map(([, report]) => report.errorKind);
    expect(kinds).toEqual(reported ? ['satir_duzeni'] : []);
  });
});

it.each([
  ['internal', 'android', true],
  ['internal', 'ios', false],
  ['public', 'android', false],
  ['public', 'ios', false],
] as const)('in the %s build on %s: %s', async (flavor, os, drawn) => {
  mockEnv.flavor = flavor;
  Platform.OS = os;
  await use(null);
  await open();
  expect(await (drawn ? medine() : flowing())).toBeTruthy();
  await openSettings();
  expect(screen.queryByTestId('cizim-A') !== null).toBe(drawn);
});
