// The index of the reader (A24.6) and the jumps it asks for, drawn by the real routes with a synthetic core and a real
// user.db. How the keyboard comes and goes on a phone is not seen here (İ-34).
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { readingPosition } from '@mutalaa/content-schema/user';
import { router as appRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  AppState,
  Keyboard,
  StyleSheet,
  type AppStateStatus,
} from 'react-native';

import { mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { savePosition } from '../src/features/reader/reading-position';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { useFocusMode } from '../src/lib/focus-mode';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { usePreview } from '../src/lib/preview';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { addMeal, databasesOf, syntheticCore, type SyntheticCore } from './support/quran-core';
import { layoutOf } from './support/reader-events';
import { keepSharedValues } from './support/shared-values';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));

// Without Amiri Quran no page is drawn.
jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  isLoaded: () => true,
}));

jest.mock('expo-keep-awake', () => ({
  ...jest.requireActual<object>('expo-keep-awake'),
  activateKeepAwakeAsync: async () => {},
  deactivateKeepAwake: async () => {},
}));

const WIDTH = 360;
const HEIGHT = 600;

let core: SyntheticCore;
/** No page map. */
let unmapped: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
const openWordCard = useReader.getState().openWordCard;

beforeAll(() => {
  core = syntheticCore();
  unmapped = syntheticCore();
  unmapped.db.exec('DELETE FROM page_map');
});

const use = (content: SyntheticCore, version = '2000.1.1') => {
  mockGate.databases = { ...databasesOf(content.sql, version), user } as Databases;
};

beforeEach(async () => {
  newDocumentRoot();
  user = await openUserDb();
  opened.push(user);
  use(core);
  kvStorage.removeItem(KV_KEYS.readingPosition);
  useReader.setState({
    page: null,
    unit: 'sayfa',
    place: null,
    areaWidth: 0,
    tab: 'sayfa',
    sheet: null,
    jump: null,
    returnStack: [],
    openWordCard,
  });
  useFocusMode.setState({ hidden: false });
  usePreview.setState({ reduceMotion: false });
  useSettings.setState(DEFAULT_SETTINGS);
  keepSharedValues();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const found = (testID: string) => screen.findByTestId(testID);
const pageNumber = () => screen.getByTestId('sayfa-numarasi');
const rows = () => user.select().from(readingPosition).all();
const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

async function appTo(state: AppStateStatus) {
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: AppStateStatus) => void);
  await act(() => listeners.forEach((listener) => listener(state)));
}

const setWidth = async () =>
  fireEvent(await found('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT));

/** The reader with its pages, and the index above it. */
async function openIndex() {
  const router = await renderRouter('./src/app', { initialUrl: '/oku' });
  await setWidth();
  await found('sayfa-icerik-1');
  await press('fihrist-ac');
  await found('fihrist-sure-q:2:1');
  return router;
}

async function type(field: 'fihrist-ayet' | 'fihrist-sayfa', text: string) {
  await fireEvent.changeText(screen.getByTestId(field), text);
  await press(`${field}-git`);
}

describe('a choice of the index', () => {
  it.each([
    ['a typed ayah', () => type('fihrist-ayet', '2:255'), 26, 'q:2:255'],
    ['a typed page', () => type('fihrist-sayfa', '2'), 2, 'q:2:4'],
    ['a surah', () => press('fihrist-sure-q:2:1'), 1, 'q:2:1'],
    [
      'a juz',
      async () => {
        await press('fihrist-sekme-cuz');
        await press('fihrist-cuz-q:2:3');
      },
      1,
      'q:2:3',
    ],
  ])('takes the reader to %s and keeps it', async (_name, choose, page, anchor) => {
    const router = await openIndex();
    const say = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
    say.mockClear();
    await choose();
    expect(router.getPathname()).toBe('/oku');
    await found(`sayfa-icerik-${page}`);
    expect(pageNumber()).toHaveTextContent(String(page));
    expect(useReader.getState()).toMatchObject({
      page,
      place: { anchor, ratio: 0, view: 'mushaf-c' },
      jump: null,
    });
    await appTo('background');
    expect(rows()).toEqual([
      expect.objectContaining({ anchor, offsetRatio: 0, view: 'mushaf-c', page }),
    ]);
    // The router runs the tests on fake timers.
    await act(() => jest.advanceTimersByTimeAsync(600));
    expect(say.mock.calls).toEqual([[expect.stringContaining(`Sayfa ${page}`), { queue: false }]]);
  });

  it('is made by the key of the keyboard too', async () => {
    const router = await openIndex();
    await fireEvent.changeText(screen.getByTestId('fihrist-ayet'), '2:255');
    await fireEvent(screen.getByTestId('fihrist-ayet'), 'submitEditing');
    expect(router.getPathname()).toBe('/oku');
    await found('sayfa-icerik-26');
  });

  it('closes the keyboard and leaves the bars of the reader in sight', async () => {
    await openIndex();
    await act(() => useFocusMode.setState({ hidden: true }));
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await type('fihrist-ayet', '2:255');
    await found('sayfa-icerik-26');
    expect(dismiss).toHaveBeenCalled();
    expect(useFocusMode.getState().hidden).toBe(false);
    expect(screen.getByTestId('sekme-oku')).toBeOnTheScreen();
  });

  it('keeps the tab of the meal', async () => {
    const translated = syntheticCore();
    addMeal(translated, { meal: 'elmalili', sure: 1, ayet: 1, text: 'Deneme meali bir' });
    use(translated, '2000.1.3');
    const router = await renderRouter('./src/app', { initialUrl: '/oku' });
    await setWidth();
    await fireEvent.press(await found('sekme-meal'));
    await found('meal-icerik-1');
    await press('fihrist-ac');
    await found('fihrist-ayet');
    await type('fihrist-ayet', '2:255');
    expect(router.getPathname()).toBe('/oku');
    await found('meal-icerik-26');
    expect(useReader.getState()).toMatchObject({ tab: 'meal', place: { view: 'meal' } });
  });

  it('opens the reader when the index was opened by its address', async () => {
    const router = await renderRouter('./src/app', { initialUrl: '/oku/fihrist' });
    await found('fihrist-sayfa');
    await type('fihrist-ayet', '2:255');
    expect(router.getPathname()).toBe('/oku');
    await setWidth();
    await found('sayfa-icerik-26');
    expect(useReader.getState()).toMatchObject({ page: 26, jump: null });
  });

  it('writes nothing while a jump can be taken back', async () => {
    const back = {
      route: '/oku',
      place: { anchor: 'q:1:1', ratio: 0, view: 'mushaf-c' },
      page: 1,
      selection: null,
      panel: null,
      reason: null,
    } as const;
    await openIndex();
    await act(() => useReader.setState({ returnStack: [back] }));
    await type('fihrist-ayet', '2:255');
    await found('sayfa-icerik-26');
    await appTo('background');
    expect(rows()).toEqual([]);
  });

  it('is not made when the index is only closed', async () => {
    savePosition(user, { anchor: 'q:2:255', offsetRatio: 0, view: 'mushaf-c', page: 26 });
    const router = await renderRouter('./src/app', { initialUrl: '/oku' });
    await setWidth();
    await found('sayfa-icerik-26');
    await press('fihrist-ac');
    await found('fihrist-ayet');
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await press('fihrist-kapat');
    expect(router.getPathname()).toBe('/oku');
    expect(dismiss).toHaveBeenCalled();
    expect(useReader.getState()).toMatchObject({ page: 26, jump: null });
  });

  it('closes the keyboard also when the index is left by the back key', async () => {
    await openIndex();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await act(() => appRouter.back());
    expect(dismiss).toHaveBeenCalled();
  });
});

describe('an address that is not there', () => {
  it.each([
    ['fihrist-ayet', '2:287'],
    ['fihrist-ayet', '115:1'],
    ['fihrist-ayet', 'deneme'],
    ['fihrist-ayet', ''],
    ['fihrist-sayfa', '605'],
    ['fihrist-sayfa', '0'],
  ] as const)('is said so and goes nowhere: %s %j', async (field, text) => {
    const router = await openIndex();
    await type(field, text);
    // It is said below the field that was submitted, and nowhere else.
    expect(screen.getAllByText('Bu adres bulunamadı')).toHaveLength(1);
    expect(screen.getByTestId(`${field}-hata`)).toHaveTextContent('Bu adres bulunamadı');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
      'Bu adres bulunamadı',
    );
    expect(router.getPathname()).toBe('/oku/fihrist');
    expect(useReader.getState().jump).toBeNull();
  });

  it('is no longer said once the text changes', async () => {
    await openIndex();
    await type('fihrist-ayet', '2:287');
    await fireEvent.changeText(screen.getByTestId('fihrist-ayet'), '2:28');
    expect(screen.queryByText('Bu adres bulunamadı')).toBeNull();
  });

  it('moves with the field that is wrong now', async () => {
    await openIndex();
    await type('fihrist-ayet', '2:287');
    await press('fihrist-sayfa-git');
    expect(screen.getByTestId('fihrist-sayfa-hata')).toBeOnTheScreen();
    expect(screen.queryByTestId('fihrist-ayet-hata')).toBeNull();
  });
});

describe('a core without a page map', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    use(unmapped, '2000.1.2');
  });

  it('offers no page, and takes the groups of ayahs to a surah and a juz', async () => {
    useSettings.setState({ readingLayout: 'ayet_ayet' });
    const router = await renderRouter('./src/app', { initialUrl: '/oku' });
    await setWidth();
    await found('ayet-listesi-1');
    await press('fihrist-ac');
    await found('fihrist-sure-q:2:1');
    expect(screen.queryByTestId('fihrist-sayfa')).toBeNull();

    // Surah 1 is one group; surah 2 starts the second one.
    await press('fihrist-sure-q:2:1');
    expect(router.getPathname()).toBe('/oku');
    await found('ayet-listesi-2');
    await appTo('background');
    expect(rows()[0]).toMatchObject({ anchor: 'q:2:1', page: null });

    await press('fihrist-ac');
    await press('fihrist-sekme-cuz');
    await press('fihrist-cuz-q:1:1');
    await found('ayet-listesi-1');
    expect(useReader.getState().place).toMatchObject({ anchor: 'q:1:1' });
  });

  it('keeps the choice while the mushaf form is closed, and opens there on request', async () => {
    const router = await renderRouter('./src/app', { initialUrl: '/oku' });
    await found('okuyucu-hata');
    expect(screen.queryByTestId('okuyucu-konum')).toBeNull();
    await act(() => appRouter.push('/oku/fihrist'));
    await found('fihrist-sure-q:2:1');
    expect(screen.queryByTestId('fihrist-sayfa')).toBeNull();
    await press('fihrist-sure-q:2:1');

    expect(router.getPathname()).toBe('/oku');
    expect(await found('okuyucu-konum')).toHaveTextContent('Okuma konumu: 2. sûre 1');
    // The form does not change by itself; the place is written at once.
    expect(useSettings.getState().readingLayout).toBe('mushaf_meal');
    expect(rows()[0]).toMatchObject({ anchor: 'q:2:1', page: null });
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenLastCalledWith(
      'Okuma konumu: 2. sûre 1',
    );

    await press('ayet-ayet-oku');
    await setWidth();
    await found('ayet-listesi-2');
    expect(useReader.getState()).toMatchObject({ unit: 'bolum', place: { anchor: 'q:2:1' } });
  });

  it('does not stay on the group that was open before the mushaf form was chosen', async () => {
    useSettings.setState({ readingLayout: 'ayet_ayet' });
    await renderRouter('./src/app', { initialUrl: '/oku' });
    await setWidth();
    await found('ayet-listesi-1');
    await act(() => useSettings.setState({ readingLayout: 'mushaf' }));
    await found('okuyucu-hata');
    await act(() => appRouter.push('/oku/fihrist'));
    await found('fihrist-sure-q:2:1');
    await press('fihrist-sure-q:2:1');
    await fireEvent.press(await found('ayet-ayet-oku'));
    await setWidth();
    await found('ayet-listesi-2');
  });
});

describe('the index for a screen reader and a finger', () => {
  it('names every choice', async () => {
    await openIndex();
    expect(screen.getByRole('header', { name: 'Fihrist' })).toBeOnTheScreen();
    expect(screen.getByTestId('fihrist-sure-q:1:1')).toHaveAccessibleName(
      'Deneme A Sûresi, 1. sûre, 7 âyet',
    );
    // A surah without a name in the core is called by its number, once.
    expect(screen.getByTestId('fihrist-sure-q:2:1')).toHaveAccessibleName('2. sûre, 286 âyet');
    expect(screen.getByTestId('fihrist-ayet')).toHaveAccessibleName('Âyet adresi');
    expect(screen.getByTestId('fihrist-sayfa')).toHaveAccessibleName('Sayfa numarası');
    expect(screen.getByTestId('fihrist-ayet-git')).toHaveAccessibleName('Âyete git');
    expect(screen.getByTestId('fihrist-sayfa-git')).toHaveAccessibleName('Sayfaya git');
    expect(screen.getByTestId('fihrist-kapat')).toHaveAccessibleName('Kapat');
    await press('fihrist-sekme-cuz');
    expect(screen.getByTestId('fihrist-cuz-q:2:3')).toHaveAccessibleName(
      'Cüz 2, başlangıcı 2. sûre 3',
    );
    expect(screen.queryByTestId('fihrist-sure-q:2:1')).toBeNull();
  });

  it('has targets of at least 48 dp', async () => {
    await openIndex();
    for (const testID of ['fihrist-ayet-git', 'fihrist-sayfa-git', 'fihrist-kapat']) {
      expect(styleOf(testID)).toMatchObject({ minHeight: 48, minWidth: 48 });
    }
    for (const testID of ['fihrist-ayet', 'fihrist-sayfa', 'fihrist-sure-q:2:1']) {
      expect(styleOf(testID)).toMatchObject({ minHeight: 48 });
    }
    await press('fihrist-sekme-cuz');
    expect(styleOf('fihrist-cuz-q:1:1')).toMatchObject({ minHeight: 48, minWidth: 64 });
  });
});
