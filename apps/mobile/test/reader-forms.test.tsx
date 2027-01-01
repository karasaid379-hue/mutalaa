// The forms of the reader, its meal and its sheets (A24.5), drawn by the real routes with a synthetic core. Every text
// is made up ("Deneme ..."). How a sheet moves and where a line breaks are not seen here (İ-34).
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
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AccessibilityInfo,
  AppState,
  Dimensions,
  Linking,
  ScrollView,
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
import {
  addCredit,
  addMeal,
  databasesOf,
  syntheticCore,
  type SyntheticCore,
} from './support/quran-core';
import { at, layoutOf, linesOf, textOf } from './support/reader-events';
import { keepSharedValues } from './support/shared-values';
import { sheetCalls } from './support/true-sheet';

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

const mockCapture = jest.fn<(error: unknown, report: { errorKind: string }) => void>();
jest.mock('../src/lib/telemetry', () => ({
  ...jest.requireActual<object>('../src/lib/telemetry'),
  captureError: (error: unknown, report: { errorKind: string }) => mockCapture(error, report),
}));

const PHONE = 360;
const TABLET = 1000;
const HEIGHT = 600;

const CREDIT = 'Deneme atf\u0131: aynen.';
const URL = 'https://example.invalid/kaynak';
/** Blank lines, spaces and no final newline: none of it may change. */
const NOTICE = '\n\n  Deneme bildirimi\n# ikinci sat\u0131r  \n#  sonuncu ';

const meal = (sure: number, ayet: number) =>
  `Deneme meali ${sure}:${ayet} bir iki uc dort bes alti`;

/**
 * Page 1 is q:1:1-7 and q:2:1-3, page 2 starts at q:2:4. 1:1 is approved, 1:6 is missing, 1:7 is damaged, 2:1-2 share
 * a paragraph, and so do 2:3-4, across the two pages.
 */
function addPages(core: SyntheticCore, id: 'elmalili' | 'elmalili-sade') {
  for (let ayet = 1; ayet <= 5; ayet++) {
    addMeal(core, { meal: id, sure: 1, ayet, text: meal(1, ayet), approved: ayet === 1 });
  }
  addMeal(core, { meal: id, sure: 1, ayet: 7, text: meal(1, 7), attrs: 'x' });
  for (const [first, last] of [
    [1, 2],
    [3, 4],
  ] as const) {
    addMeal(core, {
      meal: id,
      sure: 2,
      ayet: first,
      last,
      text: meal(2, first),
      attrs: JSON.stringify({ kapsam: `q:2:${first}-${last}` }),
    });
    addMeal(core, {
      meal: id,
      sure: 2,
      ayet: last,
      text: '',
      attrs: JSON.stringify({ birlesik_ile: `meal:${id}:2:${first}` }),
    });
  }
  for (let ayet = 5; ayet <= 20; ayet++) {
    addMeal(core, { meal: id, sure: 2, ayet, text: meal(2, ayet) });
  }
}

/** Both translations. */
let core: SyntheticCore;
/** One translation, the plain one. */
let plain: SyntheticCore;
/** No translation and no credit. */
let bare: SyntheticCore;
/** No page map. */
let unmapped: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
const openWordCard = useReader.getState().openWordCard;
const window = Dimensions.get('window');

const scrollTo = (
  ScrollView as unknown as { prototype: { scrollTo: jest.Mock<(to: { y?: number }) => void> } }
).prototype.scrollTo;

function setWindow(width: number, fontScale = 1) {
  const next = { ...window, width, fontScale };
  Dimensions.set({ window: next, screen: next });
}

beforeAll(() => {
  core = syntheticCore();
  addPages(core, 'elmalili');
  addPages(core, 'elmalili-sade');
  addCredit(core, URL, CREDIT, NOTICE);
  plain = syntheticCore();
  addPages(plain, 'elmalili');
  bare = syntheticCore();
  unmapped = syntheticCore();
  addPages(unmapped, 'elmalili');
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
    returnStack: [],
    openWordCard,
  });
  useFocusMode.setState({ hidden: false });
  usePreview.setState({ reduceMotion: false });
  useSettings.setState(DEFAULT_SETTINGS);
  setWindow(PHONE);
  keepSharedValues();
  scrollTo.mockClear();
  mockCapture.mockClear();
  sheetCalls.dismiss.length = 0;
});

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  setWindow(window.width, window.fontScale);
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

/** Opens the reader and gives it its width, which makes the list. */
async function open(width = PHONE, fontScale = 1) {
  setWindow(width, fontScale);
  const router = await renderRouter('./src/app', { initialUrl: '/oku' });
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(width, HEIGHT));
  return router;
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const found = (testID: string) => screen.findByTestId(testID);
const absent = (testID: string) => expect(screen.queryByTestId(testID)).toBeNull();
const sheets = () => screen.queryAllByTestId('true-sheet');
const sheetProps = () => screen.getByTestId('true-sheet').props.sheet as Record<string, unknown>;
const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};

/** Where the scroll views with this test id were sent. */
function scrollsOf(testID: string): { y?: number }[] {
  const { calls, contexts } = scrollTo.mock;
  return calls
    .filter((_, i) => (contexts[i] as { props: { testID?: string } }).props.testID === testID)
    .map(([to]) => to);
}

/** Lays out the meal entries of a pane one under the other: 200 dp each, the text from 40, three words a line. */
async function measureMeal(pane: string) {
  const inside = within(screen.getByTestId(pane));
  let y = 0;
  for (const entry of inside.getAllByTestId(/^meal-ayet-/)) {
    const anchor = String(entry.props.testID).replace('meal-ayet-', '');
    await fireEvent(entry, 'layout', layoutOf(PHONE, 200, y));
    const text = inside.queryByTestId(`meal-${anchor}`);
    if (text !== null) {
      const lines = linesOf(textOf(text), 3, 30);
      await fireEvent(text, 'textLayout', { nativeEvent: { lines } });
      await fireEvent(text, 'layout', layoutOf(PHONE, lines.length * 30, 40));
    }
    y += 200;
  }
}

/** Lays out the paragraphs of a page one under the other: 100 dp each. */
async function measurePage(page: number) {
  const paragraphs = within(screen.getByTestId(`sayfa-kaydirici-${page}`)).getAllByTestId(
    /^(akis|besmele)-q:[0-9]+:[0-9]+$/,
  );
  let y = 0;
  for (const node of paragraphs) {
    const lines = linesOf(textOf(node), 2, 20);
    await fireEvent(node, 'textLayout', { nativeEvent: { lines } });
    await fireEvent(
      screen.getByTestId(`${String(node.props.testID)}-kap`),
      'layout',
      layoutOf(PHONE, 100, y),
    );
    y += 100;
  }
}

/** A finger takes a pane from its top down to `y` and lets go. */
async function drag(pane: string, y: number) {
  const scroller = screen.getByTestId(pane);
  await fireEvent(scroller, 'scrollBeginDrag', at(0));
  await fireEvent.scroll(scroller, at(y));
  await fireEvent(scroller, 'scrollEndDrag', at(y));
}

const rows = () => user.select().from(readingPosition).all();

async function toBackground() {
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: AppStateStatus) => void);
  await act(() => listeners.forEach((listener) => listener('background')));
}

describe('the top bar', () => {
  it('has "Aa" and "…", named for a screen reader and large enough', async () => {
    await open();
    for (const [id, letters, name] of [
      ['okuma-ayarlari-ac', 'Aa', 'Okuma ayarları'],
      ['okuyucu-menu-ac', '…', 'Diğer seçenekler'],
    ] as const) {
      const button = screen.getByTestId(id);
      expect(button).toHaveAccessibleName(name);
      expect(button).toHaveTextContent(letters);
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({
        minHeight: 48,
        minWidth: 48,
      });
    }
  });
});

describe('the sheet', () => {
  it('is one at a time, over a page that stays in reach', async () => {
    await open();
    expect(sheets()).toHaveLength(0);
    await press('okuma-ayarlari-ac');
    expect(sheets()).toHaveLength(1);
    expect(screen.getByTestId('alt-sayfa-ayarlar')).toBeOnTheScreen();
    expect(sheetProps()).toMatchObject({ dimmed: false, initialDetentIndex: 0 });
    // The back key of Android is the library's; nothing here turns it off.
    expect(sheetProps().dismissible).toBeUndefined();

    await press('okuyucu-menu-ac');
    expect(sheets()).toHaveLength(1);
    absent('alt-sayfa-ayarlar');
    await press('menu-kaynak');
    expect(sheets()).toHaveLength(1);
    expect(screen.getByTestId('alt-sayfa-kaynak')).toBeOnTheScreen();
    absent('alt-sayfa-menu');
  });

  it('closes with "Kapat"', async () => {
    await open();
    await press('okuma-ayarlari-ac');
    expect(screen.getByTestId('alt-sayfa-kapat')).toHaveAccessibleName('Kapat');
    await press('alt-sayfa-kapat');
    expect(sheetCalls.dismiss).toEqual([true]);
    expect(sheets()).toHaveLength(0);
    expect(useReader.getState().sheet).toBeNull();
  });

  it('does not slide while motion is reduced', async () => {
    usePreview.setState({ reduceMotion: true });
    await open();
    await press('okuma-ayarlari-ac');
    expect(sheetProps()).toMatchObject({ initialDetentAnimated: false });
    await press('alt-sayfa-kapat');
    expect(sheetCalls.dismiss).toEqual([false]);
  });

  it('closes when the reader is left', async () => {
    await open();
    await press('okuma-ayarlari-ac');
    await act(() => appRouter.push('/oku/fihrist'));
    expect(sheetCalls.dismiss).toEqual([false]);
    expect(useReader.getState().sheet).toBeNull();
  });
});

describe('the header of the sheet', () => {
  it.each([
    ['okuma-ayarlari-ac', undefined, 'alt-sayfa-ayarlar'],
    ['okuyucu-menu-ac', 'menu-kaynak', 'alt-sayfa-kaynak'],
  ])('holds the title and "Kapat" above what scrolls (%s)', async (button, then, sheet) => {
    await open(PHONE, 2);
    await press(button);
    if (then !== undefined) await press(then);
    await found(sheet);
    const header = within(screen.getByTestId('alt-sayfa-baslik'));
    expect(header.getByRole('header')).toBeOnTheScreen();
    expect(header.getByTestId('alt-sayfa-kapat')).toHaveAccessibleName('Kapat');
    const scroller = within(screen.getByTestId('alt-sayfa-kaydirici'));
    expect(scroller.getByTestId(sheet)).toBeOnTheScreen();
    expect(scroller.queryByTestId('alt-sayfa-kapat')).toBeNull();
    // Bounded by the sheet, so that the content scrolls below the header.
    expect(sheetProps().style).toEqual({ flex: 1 });
  });

  it('leaves the menu as high as its content', async () => {
    await open();
    await press('okuyucu-menu-ac');
    expect(screen.getByTestId('alt-sayfa-baslik')).toBeOnTheScreen();
    expect(sheetProps()).toMatchObject({ detents: ['auto'], dimmed: false });
    expect(sheetProps().style).toBeUndefined();
    absent('alt-sayfa-kaydirici');
  });
});

describe('the reading settings', () => {
  async function openSettings(width = PHONE) {
    await open(width);
    await press('okuma-ayarlari-ac');
    await found('alt-sayfa-ayarlar');
  }

  it('change the form, and keep it when it is chosen again', async () => {
    await openSettings();
    await press('bicim-mushaf_meal');
    expect(useSettings.getState().readingLayout).toBe('mushaf_meal');
    expect(await found('okuyucu-sekmeler')).toBeOnTheScreen();
    await press('bicim-mushaf_meal');
    expect(useSettings.getState().readingLayout).toBe('mushaf_meal');
    // The sheet stays while the form changes under it.
    expect(screen.getByTestId('alt-sayfa-ayarlar')).toBeOnTheScreen();
    await press('bicim-ayet_ayet');
    expect(await found('ayet-kaydirici-1')).toBeOnTheScreen();
  });

  it('offer only the translations of the content, without touching the choice', async () => {
    use(plain);
    useSettings.setState({ mealId: 'elmalili-sade' });
    await openSettings();
    expect(await found('meal-elmalili')).toBeOnTheScreen();
    absent('meal-elmalili-sade');
    expect(useSettings.getState().mealId).toBe('elmalili-sade');
  });

  it('change the translation', async () => {
    await openSettings();
    await fireEvent.press(await found('meal-elmalili-sade'));
    expect(useSettings.getState().mealId).toBe('elmalili-sade');
  });

  it('offer no translation when there is none', async () => {
    use(bare);
    await openSettings();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    absent('meal-elmalili');
    absent('meal-elmalili-sade');
  });

  it('change the theme and the two sizes', async () => {
    await openSettings();
    await press('tema-gece');
    expect(useSettings.getState().theme).toBe('gece');
    expect(screen.getByTestId('arapca-deger')).toHaveTextContent('%100');
    await press('arapca-artir');
    expect(useSettings.getState().arabicScale).toBeGreaterThan(1);
    await press('turkce-azalt');
    expect(useSettings.getState().turkishScale).toBeLessThan(1);
    expect(screen.getByTestId('turkce-azalt')).toHaveAccessibleName(/Türkçe/);
  });

  it('stop at the ends of the steps', async () => {
    useSettings.setState({ arabicScale: 100, turkishScale: 0.01 });
    await openSettings();
    expect(screen.getByTestId('arapca-artir')).toBeDisabled();
    expect(screen.getByTestId('turkce-azalt')).toBeDisabled();
  });

  it('ask about linked panels only where two stand side by side', async () => {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    await openSettings();
    absent('paneller-bagli');
    await press('alt-sayfa-kapat');
    await fireEvent(screen.getByTestId('sayfa-alani'), 'layout', layoutOf(TABLET, HEIGHT));
    await press('okuma-ayarlari-ac');
    await press('paneller-bagli');
    expect(useSettings.getState().panelsLinked).toBe(false);
  });
});

describe('the forms', () => {
  it('show only the page in the mushaf form', async () => {
    useSettings.setState({ readingLayout: 'mushaf' });
    await open();
    await found('sayfa-icerik-1');
    absent('meal-kaydirici-1');
    absent('okuyucu-sekmeler');
  });

  it('put the meal behind a tab on a narrow screen', async () => {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    await open();
    await found('sayfa-icerik-1');
    absent('meal-kaydirici-1');
    await press('sekme-meal');
    expect(await found('meal-icerik-1')).toBeOnTheScreen();
    absent('sayfa-kaydirici-1');
    await press('sekme-sayfa');
    expect(await found('sayfa-icerik-1')).toBeOnTheScreen();
  });

  it('put the meal left of the page from 900 dp', async () => {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    await open(TABLET);
    await found('meal-icerik-1');
    await found('sayfa-icerik-1');
    absent('okuyucu-sekmeler');
    const panes = screen.getAllByTestId(/^(meal|sayfa)-kaydirici-1$/);
    expect(panes.map((pane) => pane.props.testID)).toEqual([
      'meal-kaydirici-1',
      'sayfa-kaydirici-1',
    ]);
    for (const pane of panes) {
      expect(StyleSheet.flatten(pane.props.style)).toMatchObject({ width: TABLET / 2 });
    }
  });

  it('show each ayah with its meal below it', async () => {
    useSettings.setState({ readingLayout: 'ayet_ayet' });
    await open();
    await found('ayet-listesi-1');
    const item = within(screen.getByTestId('oge-q:1:2'));
    expect(item.getByTestId('kelime-q:1:2:1')).toBeOnTheScreen();
    expect(item.getByTestId('meal-q:1:2')).toHaveTextContent(meal(1, 2));
    absent('okuyucu-sekmeler');
  });

  // The ayahs are measured from the top of their list: nothing of the pane may stand above it.
  it('keep the card of an unreadable meal inside the list of ayahs', async () => {
    const sql: SqlExecutor = {
      get: core.sql.get,
      all: <Row extends object>(query: string, params?: readonly SqlValue[]) =>
        query.includes("kind = 'meal'")
          ? Promise.reject(new Error('Deneme'))
          : core.sql.all<Row>(query, params),
    };
    mockGate.databases = { ...databasesOf(sql, '2000.1.4'), user } as Databases;
    useSettings.setState({ readingLayout: 'ayet_ayet' });
    await open();
    const list = within(await found('ayet-listesi-1'));
    expect(list.getByTestId('meal-hata')).toBeOnTheScreen();
    expect(list.getByTestId('oge-q:1:1')).toBeOnTheScreen();
  });
});

describe('the meal', () => {
  async function openMeal(width = PHONE) {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    useReader.setState({ tab: 'meal' });
    await open(width);
    await found('meal-icerik-1');
    await found('meal-etiket-q:1:1');
  }

  beforeEach(() => {
    savePosition(user, { anchor: 'q:1:1', offsetRatio: 0, view: 'meal', page: 1 });
  });

  it('badges what is not approved, and only that', async () => {
    await openMeal();
    absent('meal-dogrulanmamis-q:1:1');
    expect(screen.getByTestId('meal-dogrulanmamis-q:1:2')).toBeOnTheScreen();
  });

  it('says what is missing and what is damaged', async () => {
    await openMeal();
    expect(screen.getByTestId('meal-eksik-q:1:6')).toBeOnTheScreen();
    expect(screen.getByTestId('meal-bozuk-q:1:7')).toBeOnTheScreen();
    expect(mockCapture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ errorKind: 'meal_birimi' }),
    );
  });

  it('shows a card without any translation, and keeps the choice', async () => {
    use(bare);
    useSettings.setState({ readingLayout: 'mushaf_meal', mealId: 'elmalili-sade' });
    useReader.setState({ tab: 'meal' });
    await open();
    expect(await found('meal-yok')).toBeOnTheScreen();
    expect(useSettings.getState().mealId).toBe('elmalili-sade');
  });

  it('shows a merged paragraph once, with a link for the other ayah', async () => {
    await openMeal();
    expect(screen.getAllByText(meal(2, 1))).toHaveLength(1);
    expect(screen.getByTestId('meal-bagli-q:2:2')).toHaveAccessibleName(/1 ile birlikte$/);
    absent('meal-q:2:2');
  });

  it('leads to a paragraph on another page', async () => {
    savePosition(user, { anchor: 'q:2:4', offsetRatio: 0, view: 'meal', page: 2 });
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    useReader.setState({ tab: 'meal' });
    await open();
    await fireEvent.press(await found('meal-bagli-q:2:4'));
    await found('meal-etiket-q:2:3');
    expect(screen.getByTestId('sayfa-numarasi')).toHaveTextContent('1');
    expect(useReader.getState().place).toEqual({ anchor: 'q:2:3', ratio: 0, view: 'meal' });
  });

  it('keeps the place over the whole paragraph, and returns to it', async () => {
    await openMeal();
    await measureMeal('meal-kaydirici-1');
    // The second line of the meal of the second ayah.
    await drag('meal-kaydirici-1', 200 + 40 + 30);
    const place = useReader.getState().place!;
    expect(place).toMatchObject({ anchor: 'q:1:2', view: 'meal' });
    expect(place.ratio).toBeGreaterThan(0);
    await toBackground();
    expect(rows()[0]).toMatchObject({ view: 'meal', anchor: 'q:1:2', page: 1 });

    // The drag hid the bars, the tabs with them.
    await act(() => useFocusMode.setState({ hidden: false }));
    await press('sekme-sayfa');
    await found('sayfa-icerik-1');
    scrollTo.mockClear();
    await press('sekme-meal');
    await found('meal-etiket-q:1:1');
    await measureMeal('meal-kaydirici-1');
    expect(scrollsOf('meal-kaydirici-1')).toEqual([{ y: 270, animated: false }]);
  });
});

describe('two panes', () => {
  async function openBoth() {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    await open(TABLET);
    await found('meal-etiket-q:1:1');
    await found('sayfa-icerik-1');
    await measureMeal('meal-kaydirici-1');
    await measurePage(1);
    scrollTo.mockClear();
  }

  it('take the page to the ayah that the meal was moved to', async () => {
    await openBoth();
    await drag('meal-kaydirici-1', 400);
    expect(useReader.getState().place).toMatchObject({ anchor: 'q:1:3', view: 'meal' });
    expect(scrollsOf('sayfa-kaydirici-1').length).toBeGreaterThan(0);
    expect(scrollsOf('meal-kaydirici-1')).toEqual([]);
  });

  it('take the meal to the ayah that the page was moved to', async () => {
    await openBoth();
    await drag('sayfa-kaydirici-1', 100);
    expect(useReader.getState().place).toMatchObject({ view: 'mushaf-c' });
    expect(scrollsOf('meal-kaydirici-1').length).toBeGreaterThan(0);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
  });

  it('move apart while they are not linked', async () => {
    useSettings.setState({ panelsLinked: false });
    await openBoth();
    await drag('meal-kaydirici-1', 400);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
    expect(useReader.getState().place).toMatchObject({ anchor: 'q:1:3', view: 'meal' });
    // The pane that was touched last writes the place.
    await drag('sayfa-kaydirici-1', 100);
    expect(useReader.getState().place).toMatchObject({ view: 'mushaf-c' });
    expect(scrollsOf('meal-kaydirici-1')).toEqual([]);
  });

  it('take nothing about the place from the pane that follows', async () => {
    await openBoth();
    await drag('meal-kaydirici-1', 400);
    const place = useReader.getState().place;
    expect(place).toMatchObject({ anchor: 'q:1:3', view: 'meal' });
    // The page reports where the app took it, at another character of its own text.
    await fireEvent(screen.getByTestId('sayfa-kaydirici-1'), 'momentumScrollEnd', at(100));
    expect(useReader.getState().place).toEqual(place);
    await toBackground();
    expect(rows()).toEqual([expect.objectContaining({ anchor: 'q:1:3', view: 'meal' })]);
  });

  it('are not moved by the app under a screen reader', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await openBoth();
    await drag('meal-kaydirici-1', 400);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
  });

  it('mark an ayah that is pressed in the meal and show it in the page', async () => {
    await openBoth();
    expect(screen.getByTestId('meal-ayet-q:1:3')).toHaveProp('accessibilityRole', 'button');
    await press('meal-ayet-q:1:3');
    expect(screen.getByTestId('meal-ayet-q:1:3').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(styleOf('meal-ayet-q:1:3').borderLeftColor).not.toBe('transparent');
    expect(styleOf('meal-ayet-q:1:2').borderLeftColor).toBe('transparent');
    expect(scrollsOf('sayfa-kaydirici-1').length).toBeGreaterThan(0);
  });

  it('show the meal of a word that is pressed in the page', async () => {
    const card = jest.fn();
    useReader.setState({ openWordCard: card });
    await openBoth();
    await press('kelime-q:1:3:1');
    expect(card).toHaveBeenCalledWith('q:1:3:1');
    expect(scrollsOf('meal-kaydirici-1')).toContainEqual({ y: 400, animated: false });
    expect(styleOf('meal-ayet-q:1:3').borderLeftColor).not.toBe('transparent');
  });
});

describe('focus mode', () => {
  const hide = () => act(() => useFocusMode.setState({ hidden: true }));
  const hidden = () => useFocusMode.getState().hidden;
  const selected = () =>
    (screen.getByTestId('meal-ayet-q:1:3').props.accessibilityState as { selected: boolean })
      .selected;

  it('brings the bars back with the first tap on a meal entry, which does nothing else', async () => {
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    await open(TABLET);
    await found('meal-etiket-q:1:1');
    await found('sayfa-icerik-1');
    await measureMeal('meal-kaydirici-1');
    await measurePage(1);
    await hide();
    scrollTo.mockClear();
    await press('meal-ayet-q:1:3');
    expect(hidden()).toBe(false);
    expect(selected()).toBe(false);
    expect(scrollsOf('sayfa-kaydirici-1')).toEqual([]);
    await press('meal-ayet-q:1:3');
    expect(selected()).toBe(true);
    expect(scrollsOf('sayfa-kaydirici-1').length).toBeGreaterThan(0);
  });

  it('brings the bars back with the first tap on "… ile birlikte"', async () => {
    savePosition(user, { anchor: 'q:2:4', offsetRatio: 0, view: 'meal', page: 2 });
    useSettings.setState({ readingLayout: 'mushaf_meal' });
    useReader.setState({ tab: 'meal' });
    await open();
    await found('meal-bagli-q:2:4');
    await hide();
    await press('meal-bagli-q:2:4');
    expect(hidden()).toBe(false);
    expect(screen.getByTestId('sayfa-numarasi')).toHaveTextContent('2');
    await press('meal-bagli-q:2:4');
    await found('meal-etiket-q:2:3');
    expect(screen.getByTestId('sayfa-numarasi')).toHaveTextContent('1');
  });
});

describe('a core without a page map', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    use(unmapped, '2000.1.2');
  });

  it('closes the mushaf form with an explanation and changes nothing by itself', async () => {
    await renderRouter('./src/app', { initialUrl: '/oku' });
    expect(await found('okuyucu-hata')).toBeOnTheScreen();
    expect(useSettings.getState().readingLayout).toBe('mushaf_meal');
    expect(console.warn).toHaveBeenCalled();
    absent('sayfa-alani');
    // With large letters the buttons stay in reach.
    const scroller = within(screen.getByTestId('okuyucu-hata-kaydirici'));
    expect(scroller.getByTestId('ayet-ayet-oku')).toBeOnTheScreen();
  });

  it('opens ayah by ayah on request, by groups, at the stored ayah', async () => {
    savePosition(user, { anchor: 'q:2:25', offsetRatio: 0, view: 'mushaf-c', page: 4 });
    await renderRouter('./src/app', { initialUrl: '/oku' });
    await fireEvent.press(await found('ayet-ayet-oku'));
    expect(useSettings.getState().readingLayout).toBe('ayet_ayet');
    await fireEvent(await found('sayfa-alani'), 'layout', layoutOf(PHONE, HEIGHT));
    // Surah 1 is one group; surah 2 is cut into groups of 20.
    expect(await found('ayet-listesi-3')).toBeOnTheScreen();
    expect(screen.getByTestId('oge-q:2:21')).toBeOnTheScreen();
    expect(useReader.getState()).toMatchObject({
      unit: 'bolum',
      place: { anchor: 'q:2:25', ratio: 0 },
    });
    expect(screen.getByText('Sonraki âyetler')).toBeOnTheScreen();
    await press('sonraki-sayfa');
    await toBackground();
    expect(rows()[0]).toMatchObject({ anchor: 'q:2:41', page: null });
  });
});

describe('"Kaynak"', () => {
  async function openSource() {
    await open();
    await press('okuyucu-menu-ac');
    await press('menu-kaynak');
    await found('alt-sayfa-kaynak');
  }

  it('shows the credit, the address and the notice exactly as the core carries them', async () => {
    const browse = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openSource();
    expect((await found('kaynak-atif')).props.children).toBe(CREDIT);
    expect(screen.getByTestId('kaynak-adres').props.children).toBe(URL);
    expect(screen.getByTestId('kaynak-bildirim').props.children).toBe(NOTICE);
    await press('kaynak-baglanti');
    expect(browse).toHaveBeenCalledWith(URL);
  });

  it('shows the licence of the Quran letters exactly as the file has it', async () => {
    await openSource();
    const file = readFileSync(
      join(__dirname, '../assets/fonts/notices/AmiriQuran-OFL.txt'),
      'utf8',
    );
    expect(screen.getByTestId('kaynak-yazi-tipi').props.children).toBe(file);
    expect(screen.getByText("Kur'an yazı tipi: Amiri Quran")).toBeOnTheScreen();
  });

  it('shows the licence of the letters of Mushaf A exactly as the file has it', async () => {
    await openSource();
    const file = readFileSync(
      join(__dirname, '../assets/fonts/notices/DigitalKhattOldMadina-LICENSE.txt'),
      'utf8',
    );
    expect(screen.getByTestId('kaynak-yazi-tipi-medine').props.children).toBe(file);
    expect(
      screen.getByText('Medine düzeninin yazı tipi: DigitalKhatt Old Madina'),
    ).toBeOnTheScreen();
  });

  it('says so when the core has no credit', async () => {
    use(plain);
    await openSource();
    expect(await found('kaynak-bulunamadi')).toBeOnTheScreen();
    expect(mockCapture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ errorKind: 'atif' }),
    );
  });
});
