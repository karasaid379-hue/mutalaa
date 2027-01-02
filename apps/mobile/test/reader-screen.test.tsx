// The reader screen (A24.4), drawn by the real routes with a synthetic core and a real user.db. How a page slides and
// where a line breaks are not seen here: the events of the layout and of the scrolling are made up (İ-34).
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
import {
  AccessibilityInfo,
  AppState,
  Dimensions,
  ScrollView,
  StyleSheet,
  type AppStateStatus,
} from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { WORDS_AFTER_MS } from '../src/features/reader/hooks/useWordNodes';
import { savePosition } from '../src/features/reader/reading-position';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { useFocusMode } from '../src/lib/focus-mode';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { usePreview } from '../src/lib/preview';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import {
  addMeal,
  databasesOf,
  noQuran,
  syntheticCore,
  type SyntheticCore,
} from './support/quran-core';
import { at, layoutOf, linesOf, textOf } from './support/reader-events';
import { keepSharedValues } from './support/shared-values';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));

// Without Amiri Quran no page is drawn.
jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  isLoaded: () => true,
}));

const mockAwake = jest.fn<(on: boolean, tag: string) => void>();
jest.mock('expo-keep-awake', () => ({
  ...jest.requireActual<object>('expo-keep-awake'),
  activateKeepAwakeAsync: async (tag: string) => mockAwake(true, tag),
  deactivateKeepAwake: async (tag: string) => mockAwake(false, tag),
}));

const WIDTH = 360;
const HEIGHT = 600;
const window = Dimensions.get('window');

let core: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
const openWordCard = useReader.getState().openWordCard;

/** `scrollTo` of every scroll view of a test: the pages and the list of the pager. */
const scrollTo = (
  ScrollView as unknown as { prototype: { scrollTo: jest.Mock<(to: object) => void> } }
).prototype.scrollTo;

beforeAll(() => {
  core = syntheticCore();
  // Jest starts at twice the system font size; the reader is drawn at the usual one.
  const usual = { ...window, fontScale: 1 };
  Dimensions.set({ window: usual, screen: usual });
});

beforeEach(async () => {
  newDocumentRoot();
  user = await openUserDb();
  opened.push(user);
  mockGate.databases = { ...databasesOf(core.sql), user } as Databases;
  kvStorage.removeItem(KV_KEYS.readingPosition);
  useReader.setState({
    page: null,
    unit: 'sayfa',
    place: null,
    tab: 'sayfa',
    sheet: null,
    returnStack: [],
    openWordCard,
  });
  useFocusMode.setState({ hidden: false });
  usePreview.setState({ reduceMotion: false });
  useSettings.setState(DEFAULT_SETTINGS);
  keepSharedValues();
  scrollTo.mockClear();
  mockAwake.mockClear();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  Dimensions.set({ window, screen: window });
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

/** Gives the reader its width, which makes the list, and waits for the page. */
async function setWidth(page: number, width = WIDTH) {
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(width, HEIGHT));
  await screen.findByTestId(`sayfa-icerik-${page}`);
}

async function open(page = 1) {
  const router = await renderRouter('./src/app', { initialUrl: '/oku' });
  await setWidth(page);
  return router;
}

const list = () => screen.getByTestId('sayfalar');
const pageNumber = () => screen.getByTestId('sayfa-numarasi');
const topBar = () => screen.getByTestId('okuyucu-ust-cubuk', { includeHiddenElements: true });
const next = () => fireEvent.press(screen.getByTestId('sonraki-sayfa'));
const previous = () => fireEvent.press(screen.getByTestId('onceki-sayfa'));
const buttons = () =>
  screen
    .getByTestId('sayfa-dugmeleri')
    .queryAll((node) => /sayfa/.test(String(node.props.testID ?? '')))
    .map((node) => String(node.props.testID));

/** Where the scroll views with this test id were sent. */
function scrollsOf(testID: string): object[] {
  const { calls, contexts } = scrollTo.mock;
  return calls
    .filter((_, i) => (contexts[i] as { props: { testID?: string } }).props.testID === testID)
    .map(([to]) => to);
}

/** The list reports where it is, which also makes it draw the items around. */
const scrollList = (index: number) =>
  fireEvent.scroll(list(), {
    nativeEvent: {
      contentOffset: { x: index * WIDTH, y: 0 },
      contentSize: { width: WIDTH * 604, height: HEIGHT },
      layoutMeasurement: { width: WIDTH, height: HEIGHT },
    },
  });

async function showNeighbours(index: number) {
  await fireEvent(list(), 'layout', layoutOf(WIDTH, HEIGHT));
  await fireEvent(list(), 'contentSizeChange', WIDTH * 604, HEIGHT);
  await scrollList(index);
}

/** Lays out the paragraphs of a page one under the other, from 100 down. */
async function measurePage(page: number, wordsPerLine: number, lineHeight: number, from = 100) {
  const paragraphs = within(screen.getByTestId(`sayfa-kaydirici-${page}`)).getAllByTestId(
    /^(akis|besmele)-q:[0-9]+:[0-9]+$/,
  );
  let y = from;
  for (const node of paragraphs) {
    const lines = linesOf(textOf(node), wordsPerLine, lineHeight);
    await fireEvent(node, 'textLayout', { nativeEvent: { lines } });
    await fireEvent(
      screen.getByTestId(`${String(node.props.testID)}-kap`),
      'layout',
      layoutOf(WIDTH, lines.length * lineHeight, y),
    );
    y += lines.length * lineHeight;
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
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function appTo(state: AppStateStatus) {
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: AppStateStatus) => void);
  await act(() => listeners.forEach((listener) => listener(state)));
}

describe('opening', () => {
  it('makes no list before the width is known', async () => {
    await renderRouter('./src/app', { initialUrl: '/oku' });
    await screen.findByTestId('sayfa-alani');
    expect(screen.queryByTestId('sayfalar')).toBeNull();
    await setWidth(1);
    expect(list()).toBeOnTheScreen();
  });

  it('starts at page 1, with the pages from 604 down to 1', async () => {
    await open();
    expect(screen.getByText('Deneme A · Cüz 1 · s. 1')).toBeOnTheScreen();
    expect(list()).toHaveProp('initialScrollIndex', 603);
    expect([list().props.data[0], list().props.data[603]]).toEqual([604, 1]);
    expect(list()).toHaveProp('scrollEnabled', false);
  });

  it('runs the pages from 1 up when turned from left to right', async () => {
    useSettings.setState({ turnDirection: 'ltr' });
    await open();
    expect(list()).toHaveProp('initialScrollIndex', 0);
    expect([list().props.data[0], list().props.data[603]]).toEqual([1, 604]);
  });

  it('opens on the page of the stored anchor, whatever page was stored', async () => {
    savePosition(user, { anchor: 'q:2:255', offsetRatio: 0, view: 'mushaf-c', page: 3 });
    await open(26);
    expect(screen.getByText('2. sûre · Cüz 2 · s. 26')).toBeOnTheScreen();
    expect(list()).toHaveProp('initialScrollIndex', 578);
    expect(useReader.getState().place).toEqual({ anchor: 'q:2:255', ratio: 0, view: 'mushaf-c' });
  });

  it('says what went wrong when core has no page map', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGate.databases = { ...databasesOf(noQuran, '2000.1.2'), user } as Databases;
    await renderRouter('./src/app', { initialUrl: '/oku' });
    expect(await screen.findByTestId('okuyucu-hata')).toBeOnTheScreen();
    expect(screen.queryByTestId('sayfa-alani')).toBeNull();
    await fireEvent.press(screen.getByTestId('okuyucu-yeniden-dene'));
    expect(screen.getByTestId('ekran-oku')).toBeOnTheScreen();
  });

  it('keeps the way out in reach when the surahs cannot be read', async () => {
    const sql: SqlExecutor = {
      get: core.sql.get,
      all: <Row extends object>(query: string, params?: readonly SqlValue[]) =>
        query.includes('FROM sure')
          ? Promise.reject(new Error('Deneme'))
          : core.sql.all<Row>(query, params),
    };
    mockGate.databases = { ...databasesOf(sql, '2000.1.3'), user } as Databases;
    await renderRouter('./src/app', { initialUrl: '/oku' });
    const scroller = within(await screen.findByTestId('okuyucu-hata-kaydirici'));
    expect(scroller.getByTestId('okuyucu-yeniden-dene')).toBeOnTheScreen();
  });
});

describe('the page buttons', () => {
  it('put the next page on the left when turned from right to left', async () => {
    await open();
    expect(buttons()).toEqual(['sonraki-sayfa', 'sayfa-numarasi', 'onceki-sayfa']);
    expect(screen.getByText('Sonraki sayfa')).toBeOnTheScreen();
    expect(screen.getByText('Önceki sayfa')).toBeOnTheScreen();
    expect(pageNumber()).toHaveAccessibleName('Sayfa 1');
    expect(screen.getByTestId('onceki-sayfa')).toBeDisabled();
    expect(StyleSheet.flatten(screen.getByTestId('sonraki-sayfa').props.style)).toMatchObject({
      minHeight: 48,
      minWidth: 48,
    });
  });

  it('put it on the right when turned from left to right', async () => {
    useSettings.setState({ turnDirection: 'ltr' });
    await open();
    expect(buttons()).toEqual(['onceki-sayfa', 'sayfa-numarasi', 'sonraki-sayfa']);
  });

  it('are said with the title of the page in whole words', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Deneme A, Cüz 1, sayfa 1' })).toHaveTextContent(
      'Deneme A · Cüz 1 · s. 1',
    );
  });

  it('turn a page and back, with the title of the new page', async () => {
    await open();
    await next();
    expect(pageNumber()).toHaveTextContent('2');
    expect(screen.getByText('2. sûre · Cüz 2 · s. 2')).toBeOnTheScreen();
    expect(scrollsOf('sayfalar').at(-1)).toMatchObject({ x: 602 * WIDTH, animated: true });
    await previous();
    expect(pageNumber()).toHaveTextContent('1');
    expect(scrollsOf('sayfalar').at(-1)).toMatchObject({ x: 603 * WIDTH });
  });

  it('do not slide the page while motion is reduced', async () => {
    usePreview.setState({ reduceMotion: true });
    await open();
    await next();
    expect(scrollsOf('sayfalar').at(-1)).toMatchObject({ x: 602 * WIDTH, animated: false });
    expect(pageNumber()).toHaveTextContent('2');
  });

  it('stop at the last page', async () => {
    savePosition(user, { anchor: 'q:114:6', offsetRatio: 0, view: 'mushaf-c', page: 604 });
    await open(604);
    expect(screen.getByTestId('sonraki-sayfa')).toBeDisabled();
    expect(screen.getByTestId('onceki-sayfa')).toBeEnabled();
  });
});

describe('a swipe', () => {
  it('to the right turns to the next page when turned from right to left', async () => {
    await open();
    await act(() =>
      fireGestureHandler(getByGestureTestId('sayfalar-surukleme'), [
        { state: State.BEGAN },
        { state: State.ACTIVE, translationX: 0, velocityX: 0 },
        { translationX: WIDTH * 0.8, velocityX: 0 },
        { state: State.END, translationX: WIDTH * 0.8, velocityX: 0 },
      ]),
    );
    await waitFor(() => expect(pageNumber()).toHaveTextContent('2'));
  });
});

describe('the page that is left', () => {
  const TOP = { y: 0, animated: false };

  it('goes back to its top once it is out of sight, not before', async () => {
    await open();
    await showNeighbours(603);
    await screen.findByTestId('sayfa-kaydirici-2');
    scrollTo.mockClear();
    await next();
    // The new page is at its top before it can be seen; the old one is still on the screen.
    expect(scrollsOf('sayfa-kaydirici-2')).toContainEqual(TOP);
    await scrollList(602.5);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
    await scrollList(602);
    expect(scrollsOf('sayfa-kaydirici-1')).toContainEqual(TOP);
  });
});

// İ-34: the words are what makes a page dear to draw; a page that slides in must not have them yet.
describe('the words of a page', () => {
  const inPage = (page: number, testID: RegExp) =>
    within(screen.getByTestId(`sayfa-kaydirici-${page}`)).queryAllByTestId(testID);
  const words = (page: number) => inPage(page, /^kelime-/);
  const written = (page: number) => inPage(page, /^akis-q:/).map(textOf);
  const LONG = 3 * WORDS_AFTER_MS;

  /** Page 1 open and page 2 beside it, with the clock of the test. */
  async function twoPages() {
    await open();
    jest.useFakeTimers();
    await showNeighbours(603);
    await screen.findByTestId('sayfa-kaydirici-2');
    await wait(LONG);
  }

  it('are pieces of their own only once the page has rested, with the same text', async () => {
    await twoPages();
    expect(words(1).length).toBeGreaterThan(0);
    // A neighbour is never built word by word, however long it waits.
    expect(words(2)).toEqual([]);
    const text = written(2);
    expect(text.length).toBeGreaterThan(0);

    await next();
    await wait(WORDS_AFTER_MS - 1);
    expect(words(2)).toEqual([]);
    await wait(1);
    expect(words(2).length).toBeGreaterThan(0);
    expect(written(2)).toEqual(text);
    // The page that was left keeps them: nothing is built again while it slides away.
    expect(words(1).length).toBeGreaterThan(0);
  });

  it('are not built on a page that is passed by', async () => {
    await twoPages();
    await next();
    await wait(WORDS_AFTER_MS - 200);
    await previous();
    await wait(LONG);
    expect(words(2)).toEqual([]);
  });

  it('wait until the finger and its fling have let the page go', async () => {
    await twoPages();
    await next();
    const scroller = screen.getByTestId('sayfa-kaydirici-2');
    await fireEvent(scroller, 'scrollBeginDrag', at(0));
    await wait(LONG);
    expect(words(2)).toEqual([]);
    await fireEvent(scroller, 'scrollEndDrag', at(40));
    await fireEvent(scroller, 'momentumScrollBegin', at(40));
    await wait(LONG);
    expect(words(2)).toEqual([]);
    await fireEvent(scroller, 'momentumScrollEnd', at(80));
    await wait(WORDS_AFTER_MS);
    expect(words(2).length).toBeGreaterThan(0);
  });
});

describe('another layout', () => {
  it('keeps the open page when the width changes', async () => {
    await open();
    await next();
    await setWidth(2, 700);
    expect(list()).toHaveProp('initialScrollIndex', 602);
    expect(StyleSheet.flatten(screen.getByTestId('sayfa-kaydirici-2').props.style)).toMatchObject({
      width: 700,
    });
    expect(pageNumber()).toHaveTextContent('2');
  });

  it('keeps the open page when the direction changes', async () => {
    await open();
    await next();
    await act(() => useSettings.setState({ turnDirection: 'ltr' }));
    await screen.findByTestId('sayfa-icerik-2');
    expect(list()).toHaveProp('initialScrollIndex', 1);
    expect(pageNumber()).toHaveTextContent('2');
    expect(buttons()).toEqual(['onceki-sayfa', 'sayfa-numarasi', 'sonraki-sayfa']);
  });

  it('shows the same character again with other letters and other lines', async () => {
    await open();
    await measurePage(1, 3, 50);
    // The fourth line of the first paragraph starts with the second word of the fifth ayah.
    await drag(1, 250);
    expect(useReader.getState().place).toEqual({
      anchor: 'q:1:5',
      ratio: 7 / 13,
      view: 'mushaf-c',
    });

    scrollTo.mockClear();
    await act(() => useSettings.setState({ arabicScale: 1.5 }));
    await screen.findByTestId('sayfa-icerik-1');
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
    // Now that word is on the second line.
    await measurePage(1, 5, 80, 120);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([{ y: 200, animated: false }]);
    expect(useReader.getState().place).toEqual({
      anchor: 'q:1:5',
      ratio: 7 / 13,
      view: 'mushaf-c',
    });
  });

  it('does not take the page back from a finger that came first', async () => {
    savePosition(user, { anchor: 'q:1:5', offsetRatio: 7 / 13, view: 'mushaf-c', page: 1 });
    await open();
    await fireEvent(screen.getByTestId('sayfa-kaydirici-1'), 'scrollBeginDrag', at(0));
    await measurePage(1, 3, 50);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
  });
});

describe('the reading position', () => {
  it('is written a second after the page came to rest', async () => {
    await open();
    jest.useFakeTimers();
    await next();
    await wait(999);
    expect(rows()).toEqual([]);
    await wait(1);
    expect(rows()).toEqual([
      expect.objectContaining({
        context: 'kuran',
        view: 'mushaf-c',
        anchor: 'q:2:4',
        offsetRatio: 0,
        page: 2,
      }),
    ]);
    expect(kvStorage.getItem(KV_KEYS.readingPosition)).toContain('q:2:4');
  });

  it('is the first character of the line at the top', async () => {
    await open();
    await measurePage(1, 3, 50);
    jest.useFakeTimers();
    await drag(1, 150);
    await wait(1000);
    expect(rows()[0]).toMatchObject({ anchor: 'q:1:2', offsetRatio: 7 / 13, page: 1 });
  });

  it('is where the page stops after it went on by itself', async () => {
    await open();
    await measurePage(1, 3, 50);
    await drag(1, 150);
    await fireEvent(screen.getByTestId('sayfa-kaydirici-1'), 'momentumScrollEnd', at(250));
    expect(useReader.getState().place).toEqual({
      anchor: 'q:1:5',
      ratio: 7 / 13,
      view: 'mushaf-c',
    });
  });

  it('follows a scroll of a screen reader, which has no drag', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    await measurePage(1, 3, 50);
    await fireEvent.scroll(screen.getByTestId('sayfa-kaydirici-1'), at(250));
    expect(useReader.getState().place).toEqual({
      anchor: 'q:1:5',
      ratio: 7 / 13,
      view: 'mushaf-c',
    });
  });

  // A horizontal list that does not scroll by itself hides its pages from a finger of TalkBack on Android.
  it('turn the one page that is drawn for a screen reader, which has no list', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    expect(screen.getByTestId('sayfalar').props.horizontal).toBeUndefined();
    await next();
    expect(pageNumber()).toHaveTextContent('2');
    expect(screen.getByTestId('sayfa-kaydirici-2')).toBeOnTheScreen();
    expect(screen.queryByTestId('sayfa-kaydirici-1')).toBeNull();
  });

  it('are swiped without a list too', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    await act(() =>
      fireGestureHandler(getByGestureTestId('sayfalar-surukleme'), [
        { state: State.BEGAN },
        { state: State.ACTIVE, translationX: 0, velocityX: 0 },
        { translationX: WIDTH * 0.8, velocityX: 0 },
        { state: State.END, translationX: WIDTH * 0.8, velocityX: 0 },
      ]),
    );
    await waitFor(() => expect(screen.getByTestId('sayfa-kaydirici-2')).toBeOnTheScreen());
    expect(pageNumber()).toHaveTextContent('2');
  });

  it('keep the page and the place when a screen reader starts and stops', async () => {
    await open();
    await measurePage(1, 3, 50);
    await drag(1, 250);
    const place = useReader.getState().place;
    const turned = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.filter(([name]) => String(name) === 'screenReaderChanged')
      .at(-1)?.[1] as unknown as (on: boolean) => void;

    for (const on of [true, false]) {
      scrollTo.mockClear();
      await act(async () => turned(on));
      await screen.findByTestId('sayfa-icerik-1');
      expect(list().props.horizontal).toBe(on ? undefined : true);
      await measurePage(1, 3, 50);
      expect(scrollsOf('sayfa-kaydirici-1')).toEqual([{ y: 250, animated: false }]);
      expect(useReader.getState().place).toEqual(place);
    }
  });

  it('tells a developer which paragraph has lines that do not join, and no text', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await open();
    await measurePage(1, 3, 50);
    const paragraph = within(screen.getByTestId('sayfa-kaydirici-1')).getAllByTestId(
      /^akis-q:[0-9]+:[0-9]+$/,
    )[0]!;
    const lines = [{ text: 'Deneme', y: 0, height: 50 }];
    await fireEvent(paragraph, 'textLayout', { nativeEvent: { lines } });
    await drag(1, 110);
    await drag(1, 120);
    expect(warn.mock.calls).toEqual([
      [`Satirlar metinle eslesmedi: ${String(paragraph.props.testID)}`],
    ]);
  });

  it('is written at once when the app goes to the background', async () => {
    await open();
    await next();
    await appTo('background');
    expect(rows()[0]).toMatchObject({ anchor: 'q:2:4', page: 2 });
  });

  it('does not move by a scroll that the reader did not make', async () => {
    await open();
    await measurePage(1, 3, 50);
    await fireEvent.scroll(screen.getByTestId('sayfa-kaydirici-1'), at(250));
    await appTo('background');
    expect(rows()).toEqual([]);
  });

  it('is not written while a jump can be taken back', async () => {
    await open();
    const back = {
      route: '/oku',
      place: { anchor: 'q:1:1', ratio: 0, view: 'mushaf-c' },
      page: 1,
      selection: null,
      panel: null,
      reason: null,
    } as const;
    await act(() => useReader.setState({ returnStack: [back] }));
    await next();
    await appTo('background');
    expect(rows()).toEqual([]);
    expect(kvStorage.getItem(KV_KEYS.readingPosition)).toBeNull();
  });
});

describe('focus mode', () => {
  const tabBar = () => screen.queryByTestId('sekme-oku');
  const tap = () => fireEvent.press(screen.getByTestId('sayfa-icerik-1'));

  it('hides the top bar and the tab bar on a tap beside the words, and brings them back', async () => {
    await open();
    expect(tabBar()).toBeOnTheScreen();
    await tap();
    expect(StyleSheet.flatten(topBar().props.style)).toMatchObject({ opacity: 0 });
    expect(topBar()).toHaveProp('pointerEvents', 'none');
    expect(topBar()).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    expect(tabBar()).toBeNull();
    // The page buttons stay.
    expect(screen.getByTestId('sonraki-sayfa')).toBeOnTheScreen();
    await tap();
    expect(StyleSheet.flatten(topBar().props.style)).toMatchObject({ opacity: 1 });
    expect(tabBar()).toBeOnTheScreen();
  });

  it('starts with a drag down the page', async () => {
    await open();
    await drag(1, 10);
    expect(tabBar()).toBeOnTheScreen();
    await drag(1, 80);
    expect(tabBar()).toBeNull();
  });

  it('hides nothing while a screen reader runs', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    await tap();
    await drag(1, 80);
    expect(StyleSheet.flatten(topBar().props.style)).toMatchObject({ opacity: 1 });
    expect(tabBar()).toBeOnTheScreen();
  });

  it('keeps the screen on while the reader is in front, and ends with it', async () => {
    const router = await open();
    expect(mockAwake).toHaveBeenLastCalledWith(true, 'okuyucu');
    await tap();
    // Hidden, the button of the top bar is not there to be found; the reader is left by another way.
    expect(screen.queryByTestId('fihrist-ac')).toBeNull();
    await act(() => appRouter.push('/oku/fihrist'));
    expect(router.getPathname()).toBe('/oku/fihrist');
    expect(mockAwake).toHaveBeenLastCalledWith(false, 'okuyucu');
    expect(useFocusMode.getState().hidden).toBe(false);
  });
});

describe('the top bar', () => {
  it('leads to the index of the reader', async () => {
    const router = await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Fihrist' }));
    expect(router.getPathname()).toBe('/oku/fihrist');
  });
});

describe('words', () => {
  it('open their card with a short press, and the bars stay', async () => {
    const card = jest.fn();
    useReader.setState({ openWordCard: card });
    await open();
    await fireEvent.press(screen.getByTestId('kelime-q:1:1:1'));
    expect(card).toHaveBeenCalledWith('q:1:1:1');
    expect(useFocusMode.getState().hidden).toBe(false);
  });

  it('bring the bars back with the first press while they are hidden', async () => {
    const card = jest.fn();
    useReader.setState({ openWordCard: card });
    await open();
    await act(() => useFocusMode.setState({ hidden: true }));
    await fireEvent.press(screen.getByTestId('kelime-q:1:1:1'));
    expect(useFocusMode.getState().hidden).toBe(false);
    expect(card).not.toHaveBeenCalled();
  });
});

describe('what a screen reader is told', () => {
  it('is only the page on which the turning ends', async () => {
    await open();
    const say = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
    say.mockClear();
    jest.useFakeTimers();
    await next();
    await wait(200);
    await next();
    await wait(499);
    expect(say).not.toHaveBeenCalled();
    await wait(1);
    expect(say.mock.calls).toEqual([[expect.stringContaining('Sayfa 3'), { queue: false }]]);
  });

  // İ-34: TalkBack read neither the Quran text nor the meal. Android gives a box that has an accessibility state and
  // no label a description made of all the text inside, and TalkBack then does not go to the paragraphs.
  it('is the paragraphs of a page, not what a box around them makes of them', async () => {
    addMeal(core, { meal: 'elmalili', sure: 1, ayet: 1, text: 'Deneme meali 1:1', approved: true });
    await open();
    const boxes = (pane: string, paragraph: RegExp) => {
      const found = [];
      const first = within(screen.getByTestId(pane)).getAllByTestId(paragraph)[0]!;
      for (let node = first.parent; node && node.props.testID !== pane; node = node.parent) {
        const { accessibilityState, accessible, importantForAccessibility } = node.props;
        if (accessibilityState !== undefined && accessible !== true) {
          found.push(importantForAccessibility);
        }
      }
      return found;
    };
    // The one box of this kind is what a tap on the pane lands on; it must be out of the tree.
    expect(boxes('sayfa-kaydirici-1', /^akis-q:/)).toEqual(['no']);
    await fireEvent.press(screen.getByTestId('sekme-meal'));
    await within(screen.getByTestId('meal-kaydirici-1')).findAllByTestId(/^meal-ayet-/);
    expect(boxes('meal-kaydirici-1', /^meal-ayet-/)).toEqual(['no']);
  });
});
