// The jump chain, the chip, the back key and the deep links (K-58 items 7-10), on the real routes with a synthetic core
// and a real user.db. Page 1 holds q:1:1-7 and q:2:1-3, page 2 starts with q:2:4, q:2:255 is on page 26.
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
import type { SqlExecutor, SqlValue } from '@mutalaa/reader-core';
import { router as appRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AppState, BackHandler, Dimensions, StyleSheet, type AppStateStatus } from 'react-native';

import { mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { startSelecting } from '../src/features/reader/selection/pick';
import { savePosition } from '../src/features/reader/reading-position';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { useFocusMode } from '../src/lib/focus-mode';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { databasesOf, syntheticCore, type SyntheticCore } from './support/quran-core';
import { at, layoutOf, linesOf, textOf } from './support/reader-events';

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
jest.mock('../src/db/device', () => ({ installedPackRow: () => undefined }));

const WIDTH = 360;
const HEIGHT = 600;
const window = Dimensions.get('window');
const openWordCard = useReader.getState().openWordCard;

let core: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
/** The listeners of the back key, the last one first served, as on Android. */
const keys: (() => boolean | null | undefined)[] = [];

beforeAll(() => {
  core = syntheticCore();
  const usual = { ...window, fontScale: 1 };
  Dimensions.set({ window: usual, screen: usual });
});

const fresh = () =>
  useReader.setState({
    page: null,
    unit: 'sayfa',
    place: null,
    tab: 'sayfa',
    sheet: null,
    study: null,
    jump: null,
    returnStack: [],
    selecting: false,
    from: null,
    selection: null,
    notice: null,
    warning: null,
    openWordCard,
  });

beforeEach(async () => {
  newDocumentRoot();
  user = await openUserDb();
  opened.push(user);
  mockGate.databases = { ...databasesOf(core.sql), user } as Databases;
  kvStorage.removeItem(KV_KEYS.readingPosition);
  fresh();
  useFocusMode.setState({ hidden: false });
  useSettings.setState(DEFAULT_SETTINGS);
  keys.length = 0;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
    const key = listener as () => boolean | null | undefined;
    keys.push(key);
    return { remove: () => void keys.splice(keys.indexOf(key) >>> 0, 1) };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  Dimensions.set({ window, screen: window });
  for (const each of opened) {
    try {
      each.$client.closeSync();
    } catch {
      // A test has closed it already.
    }
  }
  removeDocumentRoots();
});

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

/** Lays out the paragraphs of a page one under the other, from 100 down. */
async function measurePage(page: number) {
  const paragraphs = within(screen.getByTestId(`sayfa-kaydirici-${page}`)).getAllByTestId(
    /^(akis|besmele)-q:[0-9]+:[0-9]+$/,
  );
  let y = 100;
  for (const node of paragraphs) {
    const lines = linesOf(textOf(node), 4, 40);
    await fireEvent(node, 'textLayout', { nativeEvent: { lines } });
    await fireEvent(
      screen.getByTestId(`${String(node.props.testID)}-kap`),
      'layout',
      layoutOf(WIDTH, lines.length * 40, y),
    );
    y += lines.length * 40;
  }
}

/** A finger takes the page from its top down to `y` and lets go. */
async function drag(page: number, y: number) {
  const scroller = screen.getByTestId(`sayfa-kaydirici-${page}`);
  await fireEvent(scroller, 'scrollBeginDrag', at(0));
  await fireEvent.scroll(scroller, at(y));
  await fireEvent(scroller, 'scrollEndDrag', at(y));
}
const rows = () => user.select().from(readingPosition).all();
const stored = () => rows()[0]?.anchor;
const copy = () =>
  (JSON.parse(kvStorage.getItem(KV_KEYS.readingPosition) ?? 'null') as { anchor: string } | null)
    ?.anchor;
const chain = () => useReader.getState().returnStack.map((entry) => entry.place.anchor);
const seed = (anchor: string, page: number) =>
  savePosition(user, { anchor, offsetRatio: 0, view: 'mushaf-c', page });
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/** The last listener that takes the key ends it; false: it goes on to the router. */
async function pressBack(): Promise<boolean> {
  let taken = false;
  await act(() => {
    for (let i = keys.length - 1; i >= 0 && !taken; i--) taken = keys[i]!() === true;
  });
  return taken;
}

async function appTo(state: AppStateStatus) {
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: AppStateStatus) => void);
  await act(() => listeners.forEach((listener) => listener(state)));
}

/** The open page; the pager draws a page it was turned to only once its list scrolls, so a jump is checked by both. */
const atPage = (page: number) => waitFor(() => expect(useReader.getState().page).toBe(page));

async function onPage(page: number) {
  await screen.findByTestId(`sayfa-icerik-${page}`);
  await atPage(page);
}

/** Opens the app at `url`, gives the reader its width and waits for `page`. */
async function open(url = '/oku', page = 1) {
  const router = await renderRouter('./src/app', { initialUrl: url });
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT));
  await onPage(page);
  return router;
}

/** A link that comes while the app runs. */
const link = (url: string) => act(() => appRouter.push(url as never));

/** A choice of the index. */
const choose = (anchor: string) =>
  act(() => useReader.setState({ jump: { kind: 'gecis', anchor } }));

describe('a link that opens the app', () => {
  it('leads to its ayah and offers the way back to the stored place', async () => {
    seed('q:1:1', 1);
    await open('/q/2/255', 26);
    expect(chain()).toEqual(['q:1:1']);
    expect(screen.getByTestId('geri-don')).toHaveTextContent('↩ Okuduğun yere dön (Deneme A 1)');
    expect(screen.getByTestId('kirinti-izi')).toBeOnTheScreen();
    await wait(2000);
    expect([stored(), copy()]).toEqual(['q:1:1', 'q:1:1']);

    await press('geri-don');
    await onPage(1);
    expect(chain()).toEqual([]);
    expect(screen.queryByTestId('geri-don-cipi')).toBeNull();
    expect(screen.queryByTestId('kirinti-izi')).toBeNull();
    expect(stored()).toBe('q:1:1');
  });

  it('has no way back without a stored place, and keeps where it went at once', async () => {
    await open('/q/2/255', 26);
    expect(chain()).toEqual([]);
    expect(screen.queryByTestId('geri-don-cipi')).toBeNull();
    expect([stored(), copy()]).toEqual(['q:2:255', 'q:2:255']);

    await screen.unmount();
    fresh();
    await open('/oku', 26);
    expect(screen.queryByTestId('geri-don-cipi')).toBeNull();
  });

  it('opens the card of a word, and picks a range of words', async () => {
    await open('/q/2/255/1', 26);
    expect(useReader.getState().study).toMatchObject({ word: 'q:2:255:1', expanded: false });
    expect(screen.getByTestId('alt-sayfa-kelime')).toBeOnTheScreen();

    await screen.unmount();
    fresh();
    await open('/q/2/255/1-2', 26);
    expect(useReader.getState()).toMatchObject({
      selecting: true,
      selection: { kind: 'kuran', segments: ['q:2:255:1-2'] },
      sheet: null,
    });
    expect(screen.getByTestId('secim-kopyala')).toBeOnTheScreen();
  });

  it('opens a range of ayahs at its first one, picked', async () => {
    await open('/q/2/4-6', 2);
    expect(useReader.getState().selection?.segments).toEqual(['q:2:4', 'q:2:5', 'q:2:6']);
  });

  it('does not pick a range that is too long, and says so', async () => {
    await open('/q/2/4-60', 2);
    expect(useReader.getState().selection).toBeNull();
    expect(screen.getByTestId('baglanti-uyarisi')).toHaveTextContent(/50 âyet/);
    await press('baglanti-uyarisi-kapat');
    expect(screen.queryByTestId('baglanti-uyarisi')).toBeNull();
  });

  it('opens the panel when it asks for it', async () => {
    await open('/q/2/255?panel=baglantilar', 26);
    expect(useReader.getState().study).toMatchObject({ word: null, expanded: true });
    expect(await screen.findByTestId('baglanti-paneli')).toBeOnTheScreen();
  });

  it.each([
    ['/q/115/1', 'Bağlantı geçersiz'],
    ['/q/2/300', 'Bağlantı geçersiz'],
    ['/q/2/255/3', 'Bağlantı geçersiz'],
    ['/q/2/255/1-9', 'Bağlantı geçersiz'],
    ['/q/2/255?panel=deneme', 'Bağlantı geçersiz'],
    ['/q/deneme', 'Bağlantı geçersiz'],
    ['/meal/elmalili/2/255', 'Bu içerik bu sürümde yok'],
  ])('%s is said so and goes nowhere: %s', async (url, said) => {
    seed('q:2:4', 2);
    await open(url, 2);
    expect(screen.getByTestId('baglanti-uyarisi')).toHaveTextContent(new RegExp(said));
    expect(chain()).toEqual([]);
    expect(useReader.getState().sheet).toBeNull();
    expect(stored()).toBe('q:2:4');
  });
});

describe('a link while the app runs', () => {
  it('writes the waiting place first, and comes back to it', async () => {
    await open();
    await press('sonraki-sayfa');
    // Less than a second: nothing is written yet.
    expect(rows()).toEqual([]);
    await link('/q/2/255');
    await onPage(26);
    expect(stored()).toBe('q:2:4');
    expect(chain()).toEqual(['q:2:4']);
    await wait(2000);
    expect(stored()).toBe('q:2:4');
  });

  it('opens the last of two that come at once', async () => {
    seed('q:1:1', 1);
    await open();
    await act(() => {
      appRouter.push('/q/2/4' as never);
      appRouter.push('/q/2/255' as never);
    });
    await onPage(26);
    expect(chain()).toEqual(['q:1:1']);
  });

  it('takes no step for the place it is at, and one for another word', async () => {
    seed('q:1:1', 1);
    await open('/q/2/255/1', 26);
    await link('/q/2/255/1');
    await waitFor(() => expect(useReader.getState().sheet).toBe('kelime'));
    expect(chain()).toEqual(['q:1:1']);
    await link('/q/2/255/2');
    await waitFor(() => expect(chain()).toEqual(['q:1:1', 'q:2:255']));
  });

  it('ends the chain when it names the start', async () => {
    seed('q:1:1', 1);
    await open('/q/2/255', 26);
    await link('/q/1/1');
    await onPage(1);
    expect(chain()).toEqual([]);
    expect(stored()).toBe('q:1:1');
  });
});

describe('while there is a chain', () => {
  async function jumped() {
    seed('q:1:1', 1);
    const router = await open('/q/2/255', 26);
    return router;
  }

  it('nothing is written: time, turning, the background', async () => {
    await jumped();
    await press('sonraki-sayfa');
    await atPage(27);
    await wait(2000);
    await appTo('background');
    expect([stored(), copy()]).toEqual(['q:1:1', 'q:1:1']);

    await screen.unmount();
    fresh();
    await open('/oku', 1);
    expect(screen.queryByTestId('geri-don-cipi')).toBeNull();
  });

  it('a choice of the index moves and leaves the start, and nothing is written', async () => {
    await jumped();
    await choose('q:2:4');
    await onPage(2);
    await wait(2000);
    expect(chain()).toEqual(['q:1:1']);
    expect(stored()).toBe('q:1:1');
  });

  it('the choice of the start ends it', async () => {
    await jumped();
    await choose('q:1:1');
    await onPage(1);
    expect(chain()).toEqual([]);
  });

  it('"Burada kal" writes the place and ends it', async () => {
    await jumped();
    await press('burada-kal');
    expect([stored(), copy()]).toEqual(['q:2:255', 'q:2:255']);
    expect(chain()).toEqual([]);
    expect(screen.queryByTestId('geri-don-cipi')).toBeNull();
    // Writing goes on as before.
    await press('sonraki-sayfa');
    await wait(2000);
    expect(stored()).toBe(useReader.getState().place?.anchor);
  });

  it('"Burada kal" that cannot write keeps the chip and says so', async () => {
    await jumped();
    user.$client.closeSync();
    await press('burada-kal');
    expect(screen.getByTestId('burada-kal-hata')).toBeOnTheScreen();
    expect(chain()).toEqual(['q:1:1']);
    expect(copy()).toBe('q:1:1');
  });

  it('goes back one step with the back key, and writes again at the start', async () => {
    await jumped();
    await link('/q/2/4');
    await onPage(2);
    expect(chain()).toEqual(['q:1:1', 'q:2:255']);

    expect(await pressBack()).toBe(true);
    await onPage(26);
    expect(chain()).toEqual(['q:1:1']);
    expect(stored()).toBe('q:1:1');

    expect(await pressBack()).toBe(true);
    await onPage(1);
    expect(chain()).toEqual([]);
    expect(await pressBack()).toBe(false);
    await press('sonraki-sayfa');
    await wait(2000);
    expect(stored()).toBe('q:2:4');
  });

  it('nothing is written while a page is scrolled', async () => {
    await jumped();
    await measurePage(26);
    await drag(26, 220);
    // The reader knows where it is now.
    expect(useReader.getState().place?.anchor).not.toBe('q:2:255');
    await wait(2000);
    await appTo('background');
    expect([stored(), copy()]).toEqual(['q:1:1', 'q:1:1']);
  });

  it('the trail keeps its room and is not read in focus mode', async () => {
    await jumped();
    await act(() => useFocusMode.setState({ hidden: true }));
    const trail = screen.getByTestId('kirinti-izi', { includeHiddenElements: true });
    expect(StyleSheet.flatten(trail.props.style)).toMatchObject({ opacity: 0 });
    expect(trail.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('the chip also stands on the tafsir screen and goes back from there', async () => {
    const router = await jumped();
    await act(() => appRouter.push('/oku/tefsir/2/255' as never));
    await waitFor(() => expect(router.getPathname()).toBe('/oku/tefsir/2/255'));
    await fireEvent.press(screen.getAllByTestId('geri-don').at(-1)!);
    await waitFor(() => expect(router.getPathname()).toBe('/oku'));
    await atPage(1);
    expect(chain()).toEqual([]);
  });

  it('a place of the trail leads back to it', async () => {
    await jumped();
    await link('/q/2/4');
    await onPage(2);
    await press('kirinti-1');
    await onPage(26);
    expect(chain()).toEqual(['q:1:1']);
  });
});

describe('while the content is slow', () => {
  it('a link waits for the page map and then comes back to the stored place', async () => {
    seed('q:1:1', 1);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const sql: SqlExecutor = {
      get: core.sql.get,
      all: async <Row extends object>(query: string, params?: readonly SqlValue[]) => {
        if (query.includes('page_map')) await held;
        return core.sql.all<Row>(query, params);
      },
    };
    mockGate.databases = { ...databasesOf(sql, '2000.1.4'), user } as Databases;
    await renderRouter('./src/app', { initialUrl: '/q/2/255' });
    await wait(500);
    expect(useReader.getState()).toMatchObject({
      page: null,
      jump: { kind: 'atlama', anchor: 'q:2:255' },
    });
    expect(stored()).toBe('q:1:1');

    await act(() => release());
    await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT));
    await atPage(26);
    expect(chain()).toEqual(['q:1:1']);
    expect(stored()).toBe('q:1:1');
  });
});

describe('without a page map', () => {
  it('takes a step back with the back key, and writes the place where the chain ends', async () => {
    const sql: SqlExecutor = {
      get: core.sql.get,
      all: <Row extends object>(query: string, params?: readonly SqlValue[]) =>
        query.includes('page_map') ? Promise.resolve([]) : core.sql.all<Row>(query, params),
    };
    mockGate.databases = { ...databasesOf(sql, '2000.1.5'), user } as Databases;
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    useReader.setState({
      returnStack: [
        {
          route: '/oku',
          place: { anchor: 'q:2:4', ratio: 0, view: 'mushaf-c' },
          page: 2,
          selection: null,
          panel: null,
          reason: null,
        },
      ],
    });
    await renderRouter('./src/app', { initialUrl: '/oku' });
    await screen.findByTestId('okuyucu-hata');

    expect(await pressBack()).toBe(true);
    expect(chain()).toEqual([]);
    expect(useReader.getState().place?.anchor).toBe('q:2:4');
    expect(stored()).toBe('q:2:4');
  });
});

describe('the back key', () => {
  it('is kept by the reader while a sheet comes or goes', async () => {
    seed('q:1:1', 1);
    await open('/q/2/255/1', 26);
    // Without the listener of the sheet, which is the last one.
    keys.pop();
    expect(await pressBack()).toBe(true);
    expect(useReader.getState().sheet).toBe('kelime');
    expect(chain()).toEqual(['q:1:1']);
  });

  it('closes the sheet, then the selection, then goes along the chain', async () => {
    seed('q:1:1', 1);
    await open('/q/2/255/1', 26);
    expect(await pressBack()).toBe(true);
    expect(useReader.getState().sheet).toBeNull();
    expect(chain()).toEqual(['q:1:1']);

    await act(() => startSelecting());
    expect(await pressBack()).toBe(true);
    expect(useReader.getState().selecting).toBe(false);
    expect(chain()).toEqual(['q:1:1']);

    expect(await pressBack()).toBe(true);
    await onPage(1);
    expect(chain()).toEqual([]);
  });

  it('is left to the router when there is nothing to take back', async () => {
    await open();
    expect(await pressBack()).toBe(false);
  });
});
