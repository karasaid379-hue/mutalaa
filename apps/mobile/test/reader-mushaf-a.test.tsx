// The reader with the lines of the Medina mushaf (K-59; A26.3), drawn by the real routes with a synthetic core. The
// phone is made up: where a word stands (`place`), and what the platform does with a finger (support/fingers.ts).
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
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Children, Component } from 'react';
import {
  AccessibilityInfo,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  View,
  type ViewProps,
} from 'react-native';
import type { TestInstance } from 'test-renderer';

import { mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { NEIGHBOUR_AFTER_MS } from '../src/features/reader/mushaf-a/draw-queue';
import type { MushafDrawing } from '../src/features/reader/mushaf-a/drawing';
import { savePosition } from '../src/features/reader/reading-position';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { useFocusMode } from '../src/lib/focus-mode';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { usePreview } from '../src/lib/preview';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { Fingers } from './support/fingers';
import {
  addMeal,
  addPageLines,
  databasesOf,
  SURAH_NAME_AR,
  syntheticCore,
  type SyntheticCore,
} from './support/quran-core';
import { layoutOf, textOf } from './support/reader-events';
import { keepSharedValues, liveAnimatedStyles, reanimated } from './support/shared-values';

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
const mockCopy = jest.fn<(text: string) => Promise<boolean>>();
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));
jest.mock('../src/db/device', () => ({ installedPackRow: () => undefined }));

const mockDrawing: { value: MushafDrawing } = { value: 'medine' };
jest.mock('../src/features/reader/mushaf-a/drawing', () => ({
  useMushafDrawing: () => mockDrawing.value,
}));

const FAMILY = 'DigitalKhattOldMadina';
const mockFont = { loaded: true, load: jest.fn<() => Promise<string>>() };
jest.mock('../src/lib/mushaf-a-font', () => ({
  MUSHAF_A_FAMILY: 'DigitalKhattOldMadina',
  isMushafAFontLoaded: () => mockFont.loaded,
  loadMushafAFont: () => mockFont.load(),
}));

const WIDTH = 360;
const HEIGHT = 611;
/** Of a row, with this width and height. */
const ROW = 40;
/** Room for the signs above the first row; 7 dp are below the last one. */
const HEAD = 4;
/** A page of eight rows starts under the empty part of fifteen. */
const TOP = HEAD + 3.5 * ROW;
const COLUMN = 344;
const SIDE = (WIDTH - COLUMN) / 2;
/** A made-up word is this wide, with this much between two. */
const ITEM = 60;
const SPACE = 10;

const window = Dimensions.get('window');
let core: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
const openWordCard = useReader.getState().openWordCard;
const card = jest.fn<(word: string) => void>();
/** What the made-up platform answers about the place of an item; a page that is not laid out gives none. */
const phone = { item: ITEM, column: COLUMN, laidOut: true };
const measured = jest.fn<(testID: string) => void>();

const hidden = { includeHiddenElements: true } as const;

beforeAll(() => {
  core = syntheticCore();
  addPageLines(core);
  addMeal(core, { meal: 'elmalili', sure: 1, ayet: 1, text: 'Deneme meal bir.' });
  const usual = { ...window, fontScale: 1 };
  Dimensions.set({ window: usual, screen: usual });
});

beforeEach(async () => {
  newDocumentRoot();
  user = await openUserDb();
  opened.push(user);
  mockGate.databases = { ...databasesOf(core.sql), user } as Databases;
  kvStorage.removeItem(KV_KEYS.readingPosition);
  useReader.setState({ ...useReader.getInitialState(), openWordCard: card });
  useFocusMode.setState({ hidden: false });
  usePreview.setState({ reduceMotion: false });
  useSettings.setState(DEFAULT_SETTINGS);
  mockDrawing.value = 'medine';
  mockFont.loaded = true;
  mockFont.load.mockReset().mockResolvedValue(FAMILY);
  mockCopy.mockReset().mockResolvedValue(true);
  card.mockReset();
  measured.mockReset();
  Object.assign(phone, { item: ITEM, column: COLUMN, laidOut: true });
  jest.spyOn(console, 'info').mockImplementation(() => {});
  keepSharedValues();
  liveAnimatedStyles();
  // The items of a row stand from its right end, one after the other.
  const { prototype } = Text as unknown as {
    prototype: {
      props: { testID: string };
      measureLayout: (row: object, done: (...box: number[]) => void) => void;
    };
  };
  jest.spyOn(prototype, 'measureLayout').mockImplementation(function (
    this: typeof prototype,
    _row,
    done,
  ) {
    const { testID } = this.props;
    measured(testID);
    if (!phone.laidOut) return;
    const { x, width } = place(testID);
    done(x, 0, width, ROW);
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  useReader.setState({ openWordCard });
  Dimensions.set({ window, screen: window });
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

/** Where an item stands in its row. */
function place(testID: string) {
  const row = screen.getByTestId(testID, hidden).parent!;
  const index = row.children.findIndex(
    (child) => typeof child !== 'string' && child.props.testID === testID,
  );
  return { x: phone.column - (index + 1) * phone.item - index * SPACE, width: phone.item };
}

/** The middle of an item in the page that is not enlarged. `row` from 0. */
function middle(testID: string, row: number, top = TOP) {
  const { x, width } = place(testID);
  return { x: SIDE + x + width / 2, y: top + (row + 0.5) * ROW };
}

/** Fake timers from here on. What the gestures send from their thread is a microtask here, which goes on. */
const freeze = () => jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function show() {
  const router = await renderRouter('./src/app', { initialUrl: '/oku' });
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT));
  return router;
}

/** Opens the reader on a drawn page. The timers are fake from then on. */
async function open(page = 1) {
  const router = await show();
  await screen.findByTestId(`sayfa-icerik-${page}`);
  freeze();
  return router;
}

const drawnPages = () =>
  screen
    .queryAllByTestId(/^sayfa-icerik-[0-9]+$/, hidden)
    .map((node) => Number(String(node.props.testID).slice('sayfa-icerik-'.length)))
    .sort((a, b) => a - b);

/** Where the page stands on the screen. */
function view(page = 1) {
  const { transform } = StyleSheet.flatten(
    screen.getByTestId(`sayfa-icerik-${page}`, hidden).props.style,
  ) as { transform: Record<string, number>[] };
  const { translateX, translateY, scale } = Object.assign({}, ...transform) as Record<
    string,
    number
  >;
  // Not -0.
  return { x: translateX! + 0, y: translateY! + 0, scale: scale! };
}

const segments = () => useReader.getState().selection?.segments;
const list = () => screen.getByTestId('sayfalar', hidden);
const scrollList = (page: number) =>
  fireEvent.scroll(list(), {
    nativeEvent: {
      contentOffset: { x: (604 - page) * WIDTH, y: 0 },
      contentSize: { width: WIDTH * 604, height: HEIGHT },
      layoutMeasurement: { width: WIDTH, height: HEIGHT },
    },
  });

/** The list learns its size, which makes it mount the pages beside the open one. */
async function neighbours(page = 1) {
  await fireEvent(list(), 'layout', layoutOf(WIDTH, HEIGHT));
  await fireEvent(list(), 'contentSizeChange', WIDTH * 604, HEIGHT);
  await scrollList(page);
  await wait(50);
}

async function tap(at: { x: number; y: number }, page = 1) {
  const fingers = new Fingers(page);
  await fingers.down(1, at.x, at.y);
  await fingers.up(1);
  return fingers;
}

describe('the page', () => {
  it('stays the flowing text while the other drawing is not chosen', async () => {
    mockDrawing.value = 'akan';
    await open();
    expect(screen.getByTestId('akis-q:1:1')).toBeOnTheScreen();
    expect(screen.queryByTestId('besmele-2', hidden)).toBeNull();
    expect(screen.queryByTestId('sayfa-buyut')).toBeNull();
    expect(mockFont.load).not.toHaveBeenCalled();
  });

  it('is eight rows with the heading in one of them, in the middle of the pane', async () => {
    await open();
    const page = screen.getByTestId('sayfa-icerik-1', hidden);
    const drawing = page.children[0] as TestInstance;
    expect(drawing.children).toHaveLength(8);
    expect(StyleSheet.flatten(drawing.props.style)).toMatchObject({
      height: HEIGHT,
      paddingTop: HEAD,
      paddingBottom: HEIGHT - 15 * ROW - HEAD,
      justifyContent: 'center',
    });
    const heading = screen.getByTestId('sure-basi-1', hidden);
    expect(StyleSheet.flatten(heading.props.style)).toMatchObject({ height: ROW, width: COLUMN });
    expect(textOf(heading)).toBe(SURAH_NAME_AR);
    expect(screen.getByTestId('besmele-2', hidden)).toBeTruthy();
    // The mark of q:1:2 is the first item of the row after its ayah.
    const row = screen.getByTestId('kelime-q:1:3:1', hidden).parent!;
    expect((row.children[0] as TestInstance).props.testID).toBe('ayet-sonu-q:1:2');
  });

  it('has fifteen rows from page 3 on', async () => {
    savePosition(user, { anchor: 'q:2:20', offsetRatio: 0, view: 'mushaf-c', page: 3 });
    await open(3);
    const page = screen.getByTestId('sayfa-icerik-3', hidden);
    expect((page.children[0] as TestInstance).children).toHaveLength(15);
    expect(useReader.getState().place?.anchor).toBe('q:2:20');
  });

  it('says that a page cannot be shown when its lines are missing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    // The synthetic lines end with page 3.
    savePosition(user, { anchor: 'q:2:40', offsetRatio: 0, view: 'mushaf-c', page: 4 });
    await show();
    expect(await screen.findByTestId('sayfa-hata')).toBeOnTheScreen();
    expect(drawnPages()).toEqual([]);
  });

  it('marks a selected word with a colour and a line, and a row without one stays as it was', async () => {
    await open();
    await act(() =>
      useReader.setState({ selecting: true, from: null, selection: null, notice: null }),
    );
    await tap(middle('kelime-q:1:1:2', 1));
    const style = (testID: string) =>
      StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style) as object;
    expect(style('kelime-q:1:1:2')).toMatchObject({ textDecorationLine: 'underline' });
    expect(style('kelime-q:1:1:1')).not.toHaveProperty('textDecorationLine');
    // The ground is below all rows: it would cover what the row above hangs down.
    expect(style('zemin-kelime-q:1:1:2')).toMatchObject({
      color: 'transparent',
      backgroundColor: expect.any(String),
    });
    expect(style('zemin-kelime-q:1:1:1')).not.toHaveProperty('backgroundColor');
    expect(screen.queryByTestId('zemin-kelime-q:1:4:1', hidden)).toBeNull();
    const order = screen
      .getAllByTestId(/^(zemin-)?kelime-q:/, hidden)
      .map((node) => String(node.props.testID).startsWith('zemin-'));
    expect(order.lastIndexOf(true)).toBeLessThan(order.indexOf(false));
  });
});

describe('the font', () => {
  const placeholder = () => screen.queryByTestId('sayfa-yukleniyor');

  it('is waited for, and nothing is drawn with another one', async () => {
    mockFont.loaded = false;
    let ready: (family: string) => void = () => {};
    mockFont.load.mockReturnValue(new Promise((resolve) => (ready = resolve)));
    await show();
    freeze();
    await wait(1000);
    expect(placeholder()).toBeOnTheScreen();
    expect(drawnPages()).toEqual([]);
    expect(screen.queryByTestId(/^(kelime|akis)-q:/, hidden)).toBeNull();
    await act(async () => ready(FAMILY));
    await wait(0);
    const word = screen.getByTestId('kelime-q:1:1:1', hidden);
    expect(StyleSheet.flatten(word.props.style)).toMatchObject({ fontFamily: FAMILY });
    expect(placeholder()).toBeNull();
  });

  it('belongs to the page that is open when it comes', async () => {
    mockFont.loaded = false;
    let ready: (family: string) => void = () => {};
    mockFont.load.mockReturnValue(new Promise((resolve) => (ready = resolve)));
    await show();
    freeze();
    await wait(100);
    await neighbours();
    await fireEvent.press(screen.getByTestId('sonraki-sayfa'));
    await scrollList(2);
    await act(async () => ready(FAMILY));
    await wait(0);
    expect(drawnPages()).toEqual([2]);
    expect(mockFont.load).toHaveBeenCalledTimes(1);
  });

  it('that fails brings the flowing text at the same place, and says so', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    savePosition(user, { anchor: 'q:2:6', offsetRatio: 0.5, view: 'mushaf-c', page: 2 });
    mockFont.loaded = false;
    mockFont.load.mockRejectedValue(new Error('Deneme'));
    await show();
    expect(await screen.findByTestId('akis-q:2:4')).toBeOnTheScreen();
    expect(screen.getByTestId('baglanti-uyarisi')).toHaveTextContent(/Medine düzeninin yazı tipi/);
    expect(useReader.getState().place).toEqual({
      anchor: 'q:2:6',
      ratio: 0.5,
      view: 'mushaf-c',
    });
    expect(useReader.getState().page).toBe(2);
    expect(screen.queryByTestId('sayfa-buyut')).toBeNull();
    // The message can be closed and does not come back by itself.
    await fireEvent.press(screen.getByTestId('baglanti-uyarisi-kapat'));
    expect(screen.queryByTestId('baglanti-uyarisi')).toBeNull();
  });

  it('that fails later than a turn keeps the page that was turned to', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockFont.loaded = false;
    let fail: (error: Error) => void = () => {};
    mockFont.load.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await show();
    freeze();
    await wait(100);
    await fireEvent.press(screen.getByTestId('sonraki-sayfa'));
    await act(async () => fail(new Error('Deneme')));
    await wait(50);
    expect(useReader.getState().page).toBe(2);
    expect(screen.getByTestId('akis-q:2:4')).toBeOnTheScreen();
  });
});

describe('the pages beside the open one', () => {
  it('are drawn one by one while the reader rests', async () => {
    savePosition(user, { anchor: 'q:2:4', offsetRatio: 0, view: 'mushaf-c', page: 2 });
    await open(2);
    await neighbours(2);
    expect(drawnPages()).toEqual([2]);
    await wait(NEIGHBOUR_AFTER_MS);
    expect(drawnPages()).toEqual([2, 3]);
    await wait(NEIGHBOUR_AFTER_MS);
    expect(drawnPages()).toEqual([1, 2, 3]);
  });

  it('are not drawn while a finger holds the pager or the page slides', async () => {
    await open();
    await neighbours();
    const fingers = new Fingers(1);
    await fingers.down(1, 100, 300);
    await fingers.move([1, 120, 300]);
    expect(fingers.taken).toEqual(['sayfalar-surukleme']);
    await wait(2000);
    expect(drawnPages()).toEqual([1]);
    await fingers.move([1, 320, 300]);
    await fingers.up(1);
    expect(useReader.getState()).toMatchObject({ page: 2, moving: false, sliding: true });
    // Not yet the page that comes in either: its drawing would stop the slide.
    await wait(200);
    expect(drawnPages()).toEqual([1]);
    await scrollList(2);
    expect(useReader.getState().sliding).toBe(false);
    expect(drawnPages()).toEqual([1, 2]);
  });

  it('were drawn before the turn, so a turn draws nothing', async () => {
    await open();
    await neighbours();
    await wait(NEIGHBOUR_AFTER_MS);
    expect(drawnPages()).toEqual([1, 2]);
    await fireEvent.press(screen.getByTestId('sonraki-sayfa'));
    await wait(200);
    expect(drawnPages()).toEqual([1, 2]);
    await scrollList(2);
    await wait(NEIGHBOUR_AFTER_MS);
    expect(drawnPages()).toEqual([1, 2, 3]);
  });

  it('come after the screen was turned under a finger', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('sayfa-buyut'));
    const fingers = new Fingers(1);
    await fingers.down(1, 180, 300);
    await fingers.move([1, 200, 300]);
    expect(useReader.getState().moving).toBe(true);
    await fireEvent(screen.getByTestId('sayfa-alani'), 'layout', layoutOf(720, HEIGHT));
    expect(useReader.getState().moving).toBe(false);
    await wait(0);
    expect(drawnPages()).toEqual([1]);
  });

  it('come also when the list never says that it stopped', async () => {
    await open();
    await neighbours();
    await fireEvent.press(screen.getByTestId('sonraki-sayfa'));
    await wait(699);
    expect(drawnPages()).toEqual([1]);
    await wait(1);
    expect(drawnPages()).toEqual([1, 2]);
  });
});

describe('a finger', () => {
  it('that is short on a word opens its card', async () => {
    await open();
    const fingers = await tap(middle('kelime-q:1:1:2', 1));
    expect(card.mock.calls).toEqual([['q:1:1:2']]);
    expect(fingers.taken).toEqual([]);
    expect(segments()).toBeUndefined();
  });

  it('that is short on a mark selects only its own ayah, also at the start of a row', async () => {
    await open();
    await tap(middle('ayet-sonu-q:1:2', 2));
    expect(segments()).toEqual(['q:1:2']);
    expect(useReader.getState().selecting).toBe(true);
    expect(screen.getByTestId('secim-kopyala')).toBeOnTheScreen();
    expect(card).not.toHaveBeenCalled();
  });

  it('picks both ends while "Seç" waits; a mark is the last word of its ayah then', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('secim-ac'));
    await tap(middle('kelime-q:1:1:2', 1));
    await tap(middle('ayet-sonu-q:1:2', 2));
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2']);
    expect(card).not.toHaveBeenCalled();
  });

  it('beside the words, on a heading or on a besmele hides the bars and brings them back', async () => {
    await open();
    const isHidden = () => useFocusMode.getState().hidden;
    await tap({ x: 20, y: TOP + 4.5 * ROW }); // the row of one word
    expect(isHidden()).toBe(true);
    await tap({ x: 180, y: TOP + 0.5 * ROW });
    expect(isHidden()).toBe(false);
    await tap({ x: 180, y: TOP + 6.5 * ROW });
    await tap({ x: 180, y: 20 }); // above the first row
    expect(isHidden()).toBe(false);
    expect(card).not.toHaveBeenCalled();
    // Hidden bars take the first press on a word.
    await act(() => useFocusMode.setState({ hidden: true }));
    await tap(middle('kelime-q:1:1:1', 1));
    expect(isHidden()).toBe(false);
    expect(card).not.toHaveBeenCalled();
  });

  it('that moves to the side before 350 ms turns the page and presses nothing', async () => {
    await open();
    const { x, y } = middle('kelime-q:1:1:2', 1);
    const fingers = new Fingers(1);
    await fingers.down(1, x, y);
    await wait(300);
    await fingers.move([1, x + 12, y]);
    expect(fingers.taken).toEqual(['sayfalar-surukleme']);
    await wait(400);
    await fingers.move([1, x + 250, y]);
    await fingers.up(1);
    expect(useReader.getState().page).toBe(2);
    expect(card).not.toHaveBeenCalled();
    expect(segments()).toBeUndefined();
  });

  it('that moves up or down on a page that fits does nothing', async () => {
    await open();
    const { x, y } = middle('kelime-q:1:1:2', 1);
    const fingers = new Fingers(1);
    await fingers.down(1, x, y);
    await fingers.move([1, x, y - 60]);
    await wait(400);
    await fingers.up(1);
    expect(fingers.taken).toEqual([]);
    expect(view()).toEqual({ x: 0, y: 0, scale: 1 });
    expect(card).not.toHaveBeenCalled();
    expect(segments()).toBeUndefined();
  });

  it('that is held for 350 ms starts a selection; lifting it is no press', async () => {
    await open();
    const { x, y } = middle('kelime-q:1:1:2', 1);
    const fingers = new Fingers(1);
    await fingers.down(1, x, y);
    await wait(349);
    expect(segments()).toBeUndefined();
    await wait(1);
    expect(segments()).toEqual(['q:1:1:2']);
    // The page belongs to the finger now, and the toolbar does not push it away.
    expect(fingers.taken).toEqual(['sayfa-jest-1']);
    expect(screen.queryByTestId('secim-cubugu')).toBeNull();
    await fingers.up(1);
    expect(card).not.toHaveBeenCalled();
    expect(segments()).toEqual(['q:1:1:2']);
    expect(screen.getByTestId('secim-kopyala')).toBeOnTheScreen();
    expect(useReader.getState().moving).toBe(false);
  });

  it('that selects takes the word card away, which would cover the toolbar', async () => {
    await open();
    await act(() => openWordCard('q:1:3:1'));
    const fingers = new Fingers(1);
    const { x, y } = middle('kelime-q:1:1:1', 1);
    await fingers.down(1, x, y);
    await wait(350);
    expect(useReader.getState().sheet).toBe('kelime');
    await fingers.up(1);
    expect(useReader.getState()).toMatchObject({ sheet: null, selecting: true });
  });

  it('that is dragged after it was held extends the selection, forwards and back', async () => {
    await open();
    const from = middle('kelime-q:1:1:2', 1);
    const next = middle('kelime-q:1:3:1', 2);
    const fingers = new Fingers(1);
    await fingers.down(1, from.x, from.y);
    await wait(350);
    await fingers.move([1, next.x, next.y]);
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2', 'q:1:3:1']);
    // Off the words it stays as it is.
    await fingers.move([1, 180, 20]);
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2', 'q:1:3:1']);
    const first = middle('kelime-q:1:1:1', 1);
    await fingers.move([1, first.x, first.y]);
    expect(segments()).toEqual(['q:1:1']);
    await fingers.up(1);
    expect(segments()).toEqual(['q:1:1']);
    expect(useReader.getState().page).toBe(1);
  });

  it('that is held beside the words selects nothing, and is no press either', async () => {
    await open();
    const fingers = new Fingers(1);
    await fingers.down(1, 20, TOP + 4.5 * ROW);
    await wait(350);
    await fingers.move([1, 40, TOP + 1.5 * ROW]);
    await fingers.up(1);
    expect(segments()).toBeUndefined();
    expect(useFocusMode.getState().hidden).toBe(false);
  });

  it('that the system takes away gives the old selection back', async () => {
    await open();
    await tap(middle('ayet-sonu-q:1:1', 1));
    const { x, y } = middle('kelime-q:1:3:1', 2);
    const fingers = new Fingers(1);
    await fingers.down(1, x, y);
    await wait(350);
    expect(segments()).toEqual(['q:1:3:1']);
    await fingers.takeAway();
    expect(segments()).toEqual(['q:1:1']);
    expect(useReader.getState().moving).toBe(false);
  });

  it('that is joined by a second one drops the selection and enlarges the page', async () => {
    await open();
    const { x, y } = middle('kelime-q:1:1:2', 1);
    const fingers = new Fingers(1);
    await fingers.down(1, x, y);
    await wait(350);
    expect(segments()).toEqual(['q:1:1:2']);
    await fingers.down(2, x - 100, y);
    expect(segments()).toBeUndefined();
    expect(useReader.getState()).toMatchObject({ selecting: false, moving: true });
    await fingers.move([1, x + 50, y], [2, x - 150, y]);
    await fingers.up(1);
    await fingers.up(2);
    expect(useReader.getState()).toMatchObject({ zoom: 2, moving: false, selection: null });
    expect(card).not.toHaveBeenCalled();
  });

  it('that is joined before it was held enlarges too, and never turns the page', async () => {
    await open();
    const fingers = new Fingers(1);
    await fingers.down(1, 100, 300);
    await fingers.down(2, 200, 300);
    expect(fingers.taken).toEqual(['sayfa-jest-1']);
    await wait(400);
    await fingers.move([1, 0, 300], [2, 300, 300]);
    await fingers.up(2);
    await fingers.up(1);
    expect(useReader.getState()).toMatchObject({ page: 1, zoom: 3 });
    expect(segments()).toBeUndefined();
    expect(card).not.toHaveBeenCalled();
  });
});

describe('what Reanimated keeps of a page', () => {
  it('puts the page under its animated view only once the view stands', async () => {
    // It keeps the view as it was when the style was bound, with all under it, long after the page is gone (İ-38).
    const underAtMount: number[] = [];
    class Bound extends Component<ViewProps> {
      override componentDidMount() {
        if (this.props.testID !== 'sayfa-icerik-1') return;
        underAtMount.push(Children.count(this.props.children));
      }
      override render() {
        return <View {...this.props} />;
      }
    }
    jest
      .spyOn(reanimated().default, 'View')
      .mockImplementation(((props: ViewProps) => <Bound {...props} />) as never);
    await open();
    expect(underAtMount).toEqual([0]);
    expect(screen.getByTestId('sayfa-icerik-1', hidden).children).not.toHaveLength(0);
  });
});

describe('an enlarged page', () => {
  const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));

  it('is made by the buttons, from 1 to 3 in steps', async () => {
    await open();
    expect(screen.getByTestId('sayfa-kucult')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Büyüt' })).toBeEnabled();
    for (const zoom of [1.5, 2, 2.5, 3]) {
      await press('sayfa-buyut');
      expect(useReader.getState().zoom).toBe(zoom);
    }
    expect(screen.getByTestId('sayfa-buyut')).toBeDisabled();
    await press('sayfa-kucult');
    expect(useReader.getState().zoom).toBe(2.5);
    const style = StyleSheet.flatten(screen.getByTestId('sayfa-buyut').props.style);
    expect(style).toMatchObject({ minWidth: 48, minHeight: 48 });
  });

  it('is moved by a drag and is not turned, up to its border', async () => {
    await open();
    await press('sayfa-buyut');
    await press('sayfa-buyut');
    const fingers = new Fingers(1);
    await fingers.down(1, 180, 300);
    await fingers.move([1, 192, 300]);
    expect(fingers.taken).toEqual(['sayfa-jest-1']);
    // It was enlarged around its middle, and the first 12 dp only decided what the finger does.
    expect(view()).toEqual({ x: -180, y: -HEIGHT / 2, scale: 2 });
    await fingers.move([1, 212, 330]);
    expect(view()).toEqual({ x: -160, y: 30 - HEIGHT / 2, scale: 2 });
    // No further than its border; the way back starts at once.
    await fingers.move([1, 212 + 300, 330]);
    expect(view()).toEqual({ x: 0, y: 30 - HEIGHT / 2, scale: 2 });
    await fingers.move([1, 212 + 290, 330]);
    expect(view()).toEqual({ x: -10, y: 30 - HEIGHT / 2, scale: 2 });
    await fingers.up(1);
    expect(useReader.getState()).toMatchObject({ page: 1, zoom: 2, moving: false });
    expect(card).not.toHaveBeenCalled();
  });

  it('keeps under two fingers what was under them, and goes on with the one that stays', async () => {
    await open();
    const fingers = new Fingers(1);
    await fingers.down(1, 80, 300);
    await fingers.down(2, 120, 300);
    await fingers.move([1, 60, 320], [2, 140, 320]);
    // The point (100, 300) of the page went to (100, 320), twice as large.
    expect(view()).toEqual({ x: -100, y: -280, scale: 2 });
    await fingers.up(2);
    expect(view()).toEqual({ x: -100, y: -280, scale: 2 });
    await fingers.move([1, 50, 310]);
    expect(view()).toEqual({ x: -110, y: -290, scale: 2 });
    await fingers.up(1);
    expect(useReader.getState()).toMatchObject({ zoom: 2, moving: false, page: 1 });
  });

  it('goes back to the usual size when the fingers let go near to it', async () => {
    await open();
    const fingers = new Fingers(1);
    await fingers.down(1, 100, 300);
    await fingers.down(2, 200, 300);
    await fingers.move([1, 99, 300], [2, 201, 300]);
    await fingers.up(1);
    await fingers.up(2);
    expect(view()).toEqual({ x: 0, y: 0, scale: 1 });
    expect(useReader.getState().zoom).toBe(1);
  });

  describe('that is thrown', () => {
    let ends: ((finished: boolean) => void)[] = [];
    /** The decay does not end by itself here. Before the page is drawn: its gesture keeps what it saw then. */
    const throws = () => {
      ends = [];
      const decay = jest.spyOn(reanimated(), 'withDecay').mockImplementation(((
        _: object,
        end: (finished: boolean) => void,
      ) => {
        ends.push(end);
        return -200;
      }) as never);
      jest
        .spyOn(reanimated(), 'cancelAnimation')
        .mockImplementation(() => ends.splice(0).forEach((end) => end(false)));
      return decay;
    };
    const drag = async (velocity: { x: number; y: number }) => {
      const fingers = new Fingers(1);
      await fingers.down(1, 180, 300);
      await fingers.move([1, 192, 300]);
      await fingers.move([1, 202, 300]);
      await fingers.up(1, velocity);
    };

    it('goes on inside its borders, and a touch that stops it is no press', async () => {
      const decay = throws();
      await open();
      await press('sayfa-buyut');
      await press('sayfa-buyut');
      await drag({ x: -900, y: 10 });
      expect(decay.mock.calls.map(([config]) => config)).toEqual([
        { velocity: -900, clamp: [-WIDTH, 0] },
      ]);
      expect(useReader.getState().moving).toBe(true);
      const { x, y } = middle('kelime-q:1:1:1', 1);
      const at = { x: 2 * x - 200, y: 2 * y - 300 };
      await tap(at);
      expect(card).not.toHaveBeenCalled();
      expect(useReader.getState().moving).toBe(false);
      // It stands where it was stopped; the next touch is a press again.
      await tap(at);
      expect(card.mock.calls).toEqual([['q:1:1:1']]);
    });

    it('is enlarged from where it is, not from where the finger took it', async () => {
      throws();
      await open();
      await press('sayfa-buyut');
      await press('sayfa-buyut');
      await drag({ x: -900, y: 10 });
      const from = view();
      expect(from.x).toBe(-200);
      await press('sayfa-buyut');
      const to = view();
      expect(to.scale).toBeGreaterThan(from.scale);
      // The middle of the pane stays.
      const middleOf = (at: typeof from) => (WIDTH / 2 - at.x) / at.scale;
      expect(middleOf(to)).toBeCloseTo(middleOf(from), 5);
    });

    it('tells nothing any more when its page is gone', async () => {
      throws();
      await open();
      await press('sayfa-buyut');
      await drag({ x: -900, y: 10 });
      expect(useReader.getState().moving).toBe(true);
      await screen.unmount();
      expect(useReader.getState().moving).toBe(false);
      useReader.setState({ zoom: 1, place: null });
      await act(async () => ends.splice(0).forEach((end) => end(false)));
      expect(useReader.getState()).toMatchObject({ zoom: 1, place: null });
    });

    it('stops at once when motion is reduced', async () => {
      usePreview.setState({ reduceMotion: true });
      const decay = throws();
      await open();
      await press('sayfa-buyut');
      await drag({ x: -900, y: 0 });
      expect(decay).not.toHaveBeenCalled();
      expect(useReader.getState().moving).toBe(false);
    });
  });

  it('keeps the enlargement on the next page, which begins at its right', async () => {
    await open();
    await neighbours();
    await wait(NEIGHBOUR_AFTER_MS);
    expect(view(2)).toEqual({ x: 0, y: 0, scale: 1 });
    await press('sayfa-buyut');
    await press('sayfa-buyut');
    // The page beside takes the same size, at the side where its first line begins.
    expect(view(2)).toEqual({ x: -WIDTH, y: 0, scale: 2 });
    await press('sonraki-sayfa');
    await scrollList(2);
    await wait(NEIGHBOUR_AFTER_MS);
    expect(useReader.getState()).toMatchObject({ page: 2, zoom: 2 });
    expect(view(2)).toEqual({ x: -WIDTH, y: 0, scale: 2 });
    // A page that is drawn only now starts there too.
    expect(view(3)).toEqual({ x: -WIDTH, y: 0, scale: 2 });
  });

  it('has no buttons on the flowing text or with a screen reader', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    expect(screen.queryByTestId('sayfa-buyut')).toBeNull();
  });
});

describe('what a finger hits', () => {
  /** A point of the page on the screen, for a page of WIDTH x HEIGHT. */
  const onScreen = (
    { x, y }: { x: number; y: number },
    at: { x: number; y: number; scale: number },
  ) => ({ x: x * at.scale + at.x, y: y * at.scale + at.y });

  const items = [
    ['kelime-q:1:1:1', 1],
    ['kelime-q:1:2:2', 1],
    ['kelime-q:1:3:1', 2],
    ['kelime-q:2:1:1', 7],
  ] as const;

  it('is the same word after the page was enlarged and moved', async () => {
    await open();
    await fireEvent.press(screen.getByTestId('sayfa-buyut'));
    for (const [testID, row] of items) {
      card.mockClear();
      // 1.5 times around the middle of the pane.
      await tap(onScreen(middle(testID, row), { x: -90, y: -150, scale: 1.5 }));
      expect(card.mock.calls).toEqual([[testID.slice('kelime-'.length)]]);
    }
    const fingers = new Fingers(1);
    await fingers.down(1, 100, 300);
    await fingers.move([1, 110, 300]);
    await fingers.move([1, 70, 340]);
    await fingers.up(1);
    for (const [testID, row] of items) {
      card.mockClear();
      await tap(onScreen(middle(testID, row), { x: -130, y: -110, scale: 1.5 }));
      expect(card.mock.calls).toEqual([[testID.slice('kelime-'.length)]]);
    }
  });

  it('is the same word after a page that is taller than its pane was scrolled', async () => {
    await open();
    // The toolbar of a selection takes a part of the room; the rows keep their height.
    await fireEvent(screen.getByTestId('sayfa-kaydirici-1'), 'layout', layoutOf(WIDTH, 400));
    const { x, y } = middle('kelime-q:2:1:1', 7);
    const fingers = new Fingers(1);
    await fingers.down(1, 180, 300);
    await fingers.move([1, 180, 290]);
    expect(fingers.taken).toEqual(['sayfa-jest-1']);
    await fingers.move([1, 180, 170]);
    await fingers.up(1);
    await tap({ x, y: y - 120 });
    // Down the page: the bars went, and the press brings them back first.
    expect(card).not.toHaveBeenCalled();
    await tap({ x, y: y - 120 });
    expect(card.mock.calls).toEqual([['q:2:1:1']]);
  });

  it('follows another size of the pane, with new places', async () => {
    await open();
    await fireEvent(screen.getByTestId('sayfa-alani'), 'layout', layoutOf(720, HEIGHT));
    await wait(100);
    // The rows are higher and the words wider in the wide pane.
    Object.assign(phone, { item: 120, column: 720 - 2 * SIDE });
    const height = Math.floor((phone.column / 17.2) * 1.8 * 2) / 2;
    // From its top. Fifteen such rows do not fit the pane and the eight do: they are not pushed down by the empty part.
    expect(view()).toEqual({ x: 0, y: 0, scale: 1 });
    const head = Math.ceil((phone.column / 17.2) * 0.2 * 2) / 2;
    for (const [testID, row] of items.slice(0, 3)) {
      card.mockClear();
      await tap({ x: SIDE + place(testID).x + 60, y: head + (row + 0.5) * height });
      expect(card.mock.calls).toEqual([[testID.slice('kelime-'.length)]]);
    }
  });

  it('stays where it is when the bars go, and the rows keep their size', async () => {
    await open();
    await tap({ x: 180, y: 20 });
    expect(useFocusMode.getState().hidden).toBe(true);
    // Without the tab bar the pages have more room.
    await fireEvent(screen.getByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT + 56));
    await fireEvent(
      screen.getByTestId('sayfa-kaydirici-1'),
      'layout',
      layoutOf(WIDTH, HEIGHT + 56),
    );
    expect(view()).toEqual({ x: 0, y: 0, scale: 1 });
    const row = screen.getByTestId('kelime-q:1:1:1', hidden).parent!;
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ height: ROW });
    await tap({ x: 180, y: 20 });
    await tap(middle('kelime-q:1:1:1', 1));
    expect(card.mock.calls).toEqual([['q:1:1:1']]);
  });

  it('is there once when the app is opened at its start', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    await screen.findAllByTestId('ekran-oku', hidden);
    await wait(100);
    expect(screen.getAllByTestId('ekran-oku', hidden)).toHaveLength(1);
  });

  it('leaves the lower inset to the tab bar, and keeps clear of it without the bar', async () => {
    await open();
    const edges = () => screen.getByTestId('ekran-oku').parent!.props.edges as object;
    expect(edges()).toMatchObject({ top: 'additive', bottom: 'off' });
    await tap({ x: 180, y: 20 });
    expect(edges()).toMatchObject({ top: 'additive', bottom: 'additive' });
  });

  it('has rows for the room that is left when the tabs come, and keeps them beside the toolbar', async () => {
    await open();
    const area = (height: number) =>
      fireEvent(screen.getByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, height));
    const rowHeight = () =>
      (
        StyleSheet.flatten(screen.getByTestId('kelime-q:1:1:1', hidden).parent!.props.style) as {
          height: number;
        }
      ).height;
    // "Sayfa | Meal" is drawn after the first layout and stays.
    await area(581);
    expect(rowHeight()).toBe(38);
    await act(() => useReader.setState({ selecting: true }));
    await area(500);
    expect(rowHeight()).toBe(38);
    await act(() => useReader.setState({ selecting: false }));
    await area(581);
    expect(rowHeight()).toBe(38);
  });

  it('is nothing while the new places are not there', async () => {
    await open();
    phone.laidOut = false;
    await tap(middle('kelime-q:1:1:1', 1));
    expect(card).not.toHaveBeenCalled();
    expect(useFocusMode.getState().hidden).toBe(false);
    phone.laidOut = true;
    await tap(middle('kelime-q:1:1:1', 1));
    expect(card.mock.calls).toEqual([['q:1:1:1']]);
  });

  it('is found by the places of its own row only', async () => {
    await open();
    expect(measured).not.toHaveBeenCalled();
    await tap(middle('kelime-q:1:7:2', 4));
    expect(measured.mock.calls).toEqual([['kelime-q:1:7:2'], ['ayet-sonu-q:1:7']]);
  });
});

describe('the place', () => {
  it('is written where the page comes to rest', async () => {
    await open();
    await fireEvent(screen.getByTestId('sayfa-kaydirici-1'), 'layout', layoutOf(WIDTH, 200));
    const fingers = new Fingers(1);
    await fingers.down(1, 180, 190);
    await fingers.move([1, 180, 180]);
    expect(useReader.getState().moving).toBe(true);
    // Rows 0 to 2 go up, and less than half of row 3.
    await fingers.move([1, 180, 180 - TOP - 3 * ROW - 10]);
    await fingers.up(1);
    expect(useReader.getState()).toMatchObject({
      moving: false,
      place: { anchor: 'q:1:5', ratio: 0, view: 'mushaf-c' },
    });
  });
});

describe('a page taller than its pane', () => {
  // A turned phone: the rows follow the width.
  const tall = async (anchor: string, page: number) => {
    useSettings.setState({ readingLayout: 'mushaf' });
    savePosition(user, { anchor, offsetRatio: 0, view: 'mushaf-c', page });
    await renderRouter('./src/app', { initialUrl: '/oku' });
    await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(1000, 300));
    await screen.findByTestId(`sayfa-icerik-${page}`);
    freeze();
  };
  const height = Math.floor((((1000 - 2 * SIDE) * 1000) / 17_200) * 1.8 * 2) / 2;
  const [head, foot] = [11.5, 19];

  it('opens at the stored place, once', async () => {
    await tall('q:2:20', 3);
    expect(view(3)).toEqual({ x: 0, y: -11 * height, scale: 1 });
    expect(useReader.getState().place?.anchor).toBe('q:2:20');
  });

  it('puts the word of its card above the card', async () => {
    await tall('q:2:14', 3);
    await act(() => useReader.getInitialState().openWordCard('q:2:23:1'));
    await wait(50);
    // The row stands at 15 % of the pane, although the page ends below it.
    expect(view(3).y).toBeCloseTo(300 * 0.15 - head - 14 * height);
    await act(() => useReader.setState({ sheet: null, study: null }));
    expect(view(3).y).toBeCloseTo(300 - head - 15 * height - foot);
  });

  it('goes back to its top once it is out of sight', async () => {
    await tall('q:2:4', 2);
    const fingers = new Fingers(2);
    await fingers.down(1, 500, 290);
    await fingers.move([1, 500, 270]);
    await fingers.move([1, 500, 70]);
    await fingers.up(1);
    expect(view(2).y).toBe(-200);
    await fireEvent.press(screen.getByTestId('sonraki-sayfa'));
    expect(view(2).y).toBe(-200);
    await fireEvent.scroll(list(), {
      nativeEvent: {
        contentOffset: { x: 601 * 1000, y: 0 },
        contentSize: { width: 1000 * 604, height: 300 },
        layoutMeasurement: { width: 1000, height: 300 },
      },
    });
    expect(view(2).y).toBe(0);
  });
});

describe('two panes', () => {
  it('mark the ayah of a pressed word in both', async () => {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    await renderRouter('./src/app', { initialUrl: '/oku' });
    await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(1000, 1000));
    await screen.findByTestId('sayfa-icerik-1');
    freeze();
    phone.column = 500 - 2 * SIDE;
    const [head, foot] = [6, 9.5];
    const row = Math.floor(((1000 - head - foot) / 15) * 2) / 2;
    const offset = (1000 - head - 15 * row - foot) / 2 + head;
    await tap({
      x: SIDE + place('kelime-q:1:3:1').x + ITEM / 2,
      y: offset + (3.5 + 2.5) * row,
    });
    expect(card.mock.calls).toEqual([['q:1:3:1']]);
    const ground = (testID: string) =>
      (
        StyleSheet.flatten(screen.queryByTestId(`zemin-${testID}`, hidden)?.props.style) as
          { backgroundColor?: string } | undefined
      )?.backgroundColor;
    expect(ground('kelime-q:1:3:2')).toBeDefined();
    expect(ground('ayet-sonu-q:1:3')).toBeDefined();
    expect(ground('ayet-sonu-q:1:2')).toBeUndefined();
  });
});

describe('a word that is drawn with other code points', () => {
  // Made up: a letter with a tanween and the small meem, a pause sign and a second word.
  const TEXT = '\u0628\u064C\u06E2 \u06DA kelime';
  const DRAWN = '\u0628\u064F\u06E2\u06DA';
  const write = (text: string, first: string, second: number) => {
    core.db.prepare("UPDATE unit SET text = ? WHERE anchor = 'q:1:2'").run(text);
    const word = core.db.prepare(
      'UPDATE quran_word SET text_uthmani = ?, char_start = ?, char_end = ? WHERE anchor = ?',
    );
    word.run(first, 0, first.length, 'q:1:2:1');
    word.run('kelime', second, second + 6, 'q:1:2:2');
  };
  beforeEach(() => write(TEXT, TEXT.slice(0, 3), 6));
  afterEach(() => write('Deneme kelime', 'Deneme', 7));

  it('is copied as the canonical text', async () => {
    await open();
    expect(screen.getByTestId('kelime-q:1:2:1', hidden)).toHaveTextContent(DRAWN);
    await tap(middle('ayet-sonu-q:1:2', 2));
    await fireEvent.press(screen.getByTestId('secim-kopyala'));
    await wait(50);
    const copied = String(mockCopy.mock.calls[0]![0]);
    expect(copied.split('\n')).toContain(TEXT);
    expect(copied).not.toContain(DRAWN);
  });

  it('is the canonical text for a screen reader on iOS, by ayah and by word', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    expect(screen.getByTestId('ayet-q:1:2')).toHaveProp('accessibilityValue', { text: TEXT });
    await act(() => useReader.setState({ selecting: true, picking: true }));
    expect(screen.getByTestId('okunur-kelime-q:1:2:1')).toHaveProp('accessibilityValue', {
      text: TEXT.slice(0, 3),
    });
  });
});

describe('a screen reader', () => {
  /** Every string that the visible tree says: text, labels, values and hints. */
  function spoken(node: TestInstance): string[] {
    const { accessibilityLabel, accessibilityValue, accessibilityHint } = node.props as {
      accessibilityLabel?: string;
      accessibilityValue?: { text?: string };
      accessibilityHint?: string;
    };
    if (node.props.importantForAccessibility === 'no-hide-descendants') return [];
    return [
      accessibilityLabel,
      accessibilityValue?.text,
      accessibilityHint,
      ...node.children.flatMap((child) => (typeof child === 'string' ? [child] : spoken(child))),
    ].filter((text) => text !== undefined);
  }
  const canonical = (text: string) =>
    /[\u0600-\u06ff]/.test(text) ||
    text === 'Deneme' ||
    text === 'kelime' ||
    /Deneme kelime/.test(text);

  const readerOn = () =>
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);

  it.each([true, false])('gets no Arabic text on Android (running: %s)', async (running) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    if (running) readerOn();
    await open();
    const pane = screen.getByTestId('sayfa-kaydirici-1');
    expect(spoken(pane).filter(canonical)).toEqual([]);
    const ayah = within(pane).getByTestId('ayet-q:2:1');
    expect(ayah).toHaveProp('accessibilityLabel', '2. sûre, 1. âyet');
    expect(ayah).toHaveProp('accessibilityHint', 'Arapça metin bu sürümde seslendirilmiyor.');
    await act(() => useReader.setState({ selecting: true, picking: true }));
    expect(spoken(pane).filter(canonical)).toEqual([]);
  });

  it('is told of an ayah of prostration, and of no other', async () => {
    readerOn();
    await open();
    expect(screen.getByTestId('ayet-q:2:2')).toHaveProp(
      'accessibilityLabel',
      '2. sûre, 2. âyet, Secde âyeti',
    );
    expect(screen.getByTestId('ayet-q:2:1')).toHaveProp('accessibilityLabel', '2. sûre, 1. âyet');
  });

  it('turns a page with no slide that would hold the drawing back', async () => {
    readerOn();
    await open();
    await fireEvent.press(screen.getByTestId('sonraki-sayfa'));
    expect(useReader.getState()).toMatchObject({ page: 2, sliding: false });
  });

  it('gets the canonical text of each ayah on iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    readerOn();
    await open();
    const ayah = screen.getByTestId('ayet-q:1:2');
    expect(ayah).toHaveProp('accessibilityLanguage', 'ar');
    expect(ayah).toHaveProp('accessibilityValue', { text: 'Deneme kelime' });
    expect(ayah.props.accessibilityHint).toBeUndefined();
  });

  it('finds one element for each ayah and heading, from the top down, and not the drawing', async () => {
    readerOn();
    await open();
    expect(screen.queryByTestId('kelime-q:1:1:1')).toBeNull();
    const bands = screen
      .getAllByTestId(/^(ayet|sure-etiketi|besmele-etiketi)-q:/)
      .map((node) => String(node.props.testID));
    expect(bands).toEqual([
      'sure-etiketi-q:1:1',
      ...[1, 2, 3, 4, 5, 6, 7].map((ayet) => `ayet-q:1:${ayet}`),
      'sure-etiketi-q:2:1',
      'besmele-etiketi-q:2:1',
      ...[1, 2, 3].map((ayet) => `ayet-q:2:${ayet}`),
    ]);
    expect(screen.getByTestId('sure-etiketi-q:1:1')).toHaveProp('accessibilityRole', 'header');
    // A double tap on an ayah is what its end mark does.
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await fireEvent.press(screen.getByTestId('ayet-q:1:3'));
    expect(segments()).toEqual(['q:1:3']);
    // The element stays under the finger and says what happened.
    expect(screen.getByTestId('ayet-q:1:3').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('ayet-q:1:2').props.accessibilityState).toEqual({ selected: false });
    expect(screen.queryByTestId('okunur-kelime-q:1:1:1')).toBeNull();
    expect(said).toHaveBeenCalledWith(expect.stringMatching(/3\. âyet seçildi\.$/));
  });

  it('finds each word and mark while "Seç" waits', async () => {
    readerOn();
    await open();
    await fireEvent.press(screen.getByTestId('secim-ac'));
    // The headings are between the words, from the top down.
    const ids = screen
      .getAllByTestId(/^(okunur-kelime|sure-etiketi|besmele-etiketi)-q:/)
      .map((node) => String(node.props.testID));
    expect(ids.indexOf('okunur-kelime-q:1:7:2')).toBeLessThan(ids.indexOf('sure-etiketi-q:2:1'));
    expect(ids.indexOf('besmele-etiketi-q:2:1')).toBeLessThan(ids.indexOf('okunur-kelime-q:2:1:1'));
    const word = screen.getByTestId('okunur-kelime-q:1:1:2');
    expect(word).toHaveProp('accessibilityLabel', 'Deneme A 1, 2. kelime');
    await fireEvent.press(word);
    expect(screen.getByTestId('okunur-kelime-q:1:1:2').props.accessibilityState).toEqual({
      selected: true,
    });
    await fireEvent.press(screen.getByTestId('okunur-ayet-sonu-q:1:2'));
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2']);
  });

  it('scrolls the page, which has no gestures then', async () => {
    readerOn();
    await open();
    await fireEvent.scroll(screen.getByTestId('sayfa-kaydirici-1'), {
      nativeEvent: { contentOffset: { x: 0, y: TOP + 3 * ROW } },
    });
    expect(useReader.getState().place?.anchor).toBe('q:1:5');
    expect(useReader.getState().moving).toBe(false);
  });
});
