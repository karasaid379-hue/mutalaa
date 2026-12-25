// Tests for the error boundaries (A21.3): the real route tree; a feature component is made to fail.
//
// A switch stays on until the test turns it off: React renders a component that threw a second time before it
// gives up, so an error that happens only once would never reach a boundary.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { reloadAppAsync } from 'expo';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useColorScheme } from 'react-native';

import { mockGate } from './router-setup';

import { captureError } from '../src/lib/telemetry';
import { expectReadable } from './readable';

const APP_DIR = './src/app';

const mockBroken = {
  search: false,
  reader: false,
  fihrist: false,
  tabBar: false,
  get gate() {
    return mockGate.broken;
  },
  set gate(broken: boolean) {
    mockGate.broken = broken;
  },
};

function mockScreen(key: keyof typeof mockBroken, testID: string) {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return function Screen() {
    if (mockBroken[key]) throw new Error(`Deneme hatasi: ${key}`);
    return <Text testID={testID}>{testID}</Text>;
  };
}

jest.mock('../src/features/search', () => ({ SearchScreen: mockScreen('search', 'ekran-ara') }));
jest.mock('../src/features/reader', () => ({
  ReaderScreen: mockScreen('reader', 'ekran-oku'),
  FihristScreen: mockScreen('fihrist', 'ekran-fihrist'),
}));
jest.mock('../src/features/audio', () => ({
  MiniPlayerSlot: () => {
    if (mockBroken.tabBar) throw new Error('Deneme hatasi: tabBar');
    return null;
  },
}));
jest.mock('../src/lib/telemetry', () => ({
  init: jest.fn(),
  setEnabled: jest.fn(),
  shutdown: jest.fn(),
  captureError: jest.fn(),
}));
jest.mock('expo', () => ({
  ...jest.requireActual<typeof import('expo')>('expo'),
  reloadAppAsync: jest.fn(async () => {}),
}));

const mockHideSplash = jest.fn();
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hide: () => mockHideSplash(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(mockBroken) as (keyof typeof mockBroken)[]) mockBroken[key] = false;
  // React and the router print every caught error.
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

describe('screen error boundary', () => {
  it('keeps the tab bar, reports the error and recovers on retry', async () => {
    mockBroken.search = true;
    await renderRouter(APP_DIR, { initialUrl: '/ara' });

    expect(screen.getByTestId('hata-ekran')).toBeOnTheScreen();
    expect(screen.getByTestId('sekme-ara')).toBeOnTheScreen();
    expect(screen.queryByTestId('hata-kok')).toBeNull();
    expect(screen.queryByTestId('hata-kutuphaneye-git')).toBeNull();
    expect(captureError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Deneme hatasi: search' }),
      { errorKind: 'ekran_siniri' },
    );

    mockBroken.search = false;
    await press('hata-yeniden-dene');
    expect(screen.getByTestId('ekran-ara')).toBeOnTheScreen();
    expect(screen.queryByTestId('hata-ekran')).toBeNull();
  });

  it('comes back when the error stays', async () => {
    mockBroken.search = true;
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    await press('hata-yeniden-dene');
    expect(screen.getByTestId('hata-ekran')).toBeOnTheScreen();
    expect(screen.queryByTestId('ekran-ara')).toBeNull();
  });

  it('lets the user go to another tab', async () => {
    mockBroken.search = true;
    const router = await renderRouter(APP_DIR, { initialUrl: '/ara' });
    await press('sekme-defterim');
    expect(router.getPathname()).toBe('/defterim');
    expect(screen.getByTestId('ekran-defterim')).toBeOnTheScreen();
  });

  it('returns to reading', async () => {
    mockBroken.search = true;
    const router = await renderRouter(APP_DIR, { initialUrl: '/ara' });
    await press('hata-okumaya-don');
    expect(router.getPathname()).toBe('/oku');
    expect(screen.getByTestId('ekran-oku')).toBeOnTheScreen();
  });

  it.each([
    ['reader', '/oku'],
    ['fihrist', '/oku/fihrist'],
  ] as const)('offers the library instead in the Oku stack (%s)', async (key, address) => {
    mockBroken[key] = true;
    const router = await renderRouter(APP_DIR, { initialUrl: address });
    expect(screen.getByTestId('hata-ekran')).toBeOnTheScreen();
    expect(screen.getByTestId('sekme-oku')).toBeOnTheScreen();
    expect(screen.queryByTestId('hata-okumaya-don')).toBeNull();

    await press('hata-kutuphaneye-git');
    expect(router.getPathname()).toBe('/kutuphane');
    expect(screen.getByTestId('ekran-kutuphane')).toBeOnTheScreen();
  });
});

describe('root error boundary', () => {
  it('takes an error of the root layout and recovers on retry', async () => {
    mockBroken.gate = true;
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    expect(screen.getByTestId('hata-kok')).toBeOnTheScreen();
    // Nothing else takes it away: the gate has not drawn anything.
    expect(mockHideSplash).toHaveBeenCalled();
    expect(captureError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Deneme hatasi: gate' }),
      { errorKind: 'kok_siniri' },
    );

    mockBroken.gate = false;
    await press('hata-yeniden-dene');
    expect(screen.getByTestId('ekran-ara')).toBeOnTheScreen();
    expect(screen.queryByTestId('hata-kok')).toBeNull();
  });

  it('takes an error of the tab layout, tab bar and all', async () => {
    mockBroken.tabBar = true;
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    expect(screen.getByTestId('hata-kok')).toBeOnTheScreen();
    expect(screen.queryByTestId('sekme-ara')).toBeNull();
    expect(screen.queryByTestId('hata-ekran')).toBeNull();

    mockBroken.tabBar = false;
    await press('hata-yeniden-dene');
    expect(screen.getByTestId('sekme-ara')).toBeOnTheScreen();
    expect(screen.getByTestId('ekran-ara')).toBeOnTheScreen();
  });

  it('returns to reading', async () => {
    mockBroken.gate = true;
    const router = await renderRouter(APP_DIR, { initialUrl: '/ara' });
    mockBroken.gate = false;
    await press('hata-okumaya-don');
    expect(router.getPathname()).toBe('/oku');
    expect(screen.getByTestId('ekran-oku')).toBeOnTheScreen();
  });

  it('leads away from a layout that keeps failing', async () => {
    function BrokenLayout(): never {
      throw new Error('Deneme hatasi: kutuphane duzeni');
    }
    const router = await renderRouter(
      { appDir: APP_DIR, overrides: { '(tabs)/kutuphane/_layout': BrokenLayout } },
      { initialUrl: '/kutuphane' },
    );
    expect(screen.getByTestId('hata-kok')).toBeOnTheScreen();

    await press('hata-okumaya-don');
    expect(router.getPathname()).toBe('/oku');
    expect(screen.getByTestId('ekran-oku')).toBeOnTheScreen();
    expect(screen.queryByTestId('hata-kok')).toBeNull();
  });

  it('reloads the app', async () => {
    mockBroken.gate = true;
    await renderRouter(APP_DIR, { initialUrl: '/oku' });
    await press('hata-yeniden-yukle');
    expect(reloadAppAsync).toHaveBeenCalledTimes(1);
  });
});

describe('error screens', () => {
  const CASES = [
    ['search', 'hata-ekran'],
    ['gate', 'hata-kok'],
  ] as const;

  afterEach(() => {
    jest.mocked(useColorScheme).mockReturnValue('light');
  });

  // The root boundary replaces the providers, so it is the one that could lose the theme.
  it.each(CASES)('are readable in the dark appearance (%s)', async (key, testID) => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    mockBroken[key] = true;
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    expectReadable(screen.getByTestId(testID), 'dark');
  });

  it.each(['search', 'gate'] as const)('have a header for screen readers (%s)', async (key) => {
    mockBroken[key] = true;
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    expect(screen.getByRole('header', { name: 'Bir sorun oluştu' })).toBeOnTheScreen();
  });
});
