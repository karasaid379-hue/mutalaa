// The word card and the panel of links (K-58 items 5 and 6), on the real routes with a synthetic core and word pack.
// Every ayah is "Deneme kelime"; the root and the lemma are made-up letter sequences.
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
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Dimensions, ScrollView } from 'react-native';

import { mockEnv, mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { useFocusMode } from '../src/lib/focus-mode';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import {
  addMeal,
  attachWords,
  databasesOf,
  syntheticCore,
  WORD_SCHEMA,
  type SyntheticCore,
} from './support/quran-core';
import { layoutOf, linesOf, textOf } from './support/reader-events';
import { sheetCalls } from './support/true-sheet';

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
/** Whether the word pack is installed. */
const mockPack = { words: true };
jest.mock('../src/db/device', () => ({
  installedPackRow: (_db: unknown, packId: string) =>
    packId === 'kelime-kok' && mockPack.words
      ? { packId, version: '2000.1.1', state: 'active' }
      : undefined,
}));

const WIDTH = 360;
const HEIGHT = 600;
const window = Dimensions.get('window');
const openWordCard = useReader.getState().openWordCard;
const ROOT = '\u0628 \u062a \u062b';
const LEMMA = '\u0628\u062a\u062b';
const LONG = `${'Deneme uzun metin. '.repeat(12)}Deneme son.`;

let core: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
/** Holds every query of the card and the panel while it is set. */
let held: Promise<void> | null = null;

const scrollTo = (
  ScrollView as unknown as { prototype: { scrollTo: jest.Mock<(to: object) => void> } }
).prototype.scrollTo;

function fillLinks(): void {
  const { db } = core;
  const words = WORD_SCHEMA;
  db.prepare(`INSERT INTO ${words}.root VALUES (1, ?, 32, 32, NULL, NULL)`).run(ROOT);
  db.prepare(`INSERT INTO ${words}.lemma VALUES (1, 'ar', ?, ?, 1, 32, NULL, 0, 'qac')`).run(
    LEMMA,
    LEMMA,
  );
  db.exec(
    `INSERT INTO ${words}.lemma_gloss VALUES (1, 'Deneme anlam', 'Deneme', NULL, 0, 'aday', 'Deneme')`,
  );
  const morph = db.prepare(`INSERT INTO ${words}.word_morph VALUES (?, 1, 1, 'N', ?)`);
  const features = '{"govde":["M","GEN"]}';
  morph.run('q:1:1:1', features);
  morph.run('q:1:2:1', features);
  for (let ayet = 1; ayet <= 30; ayet++) morph.run(`q:2:${ayet}:1`, features);
  const link = db.prepare(
    `INSERT INTO xref_idx VALUES (?, 'q:1:1', NULL, NULL, ?, NULL, NULL, 'benzer_ayet', ?, 0.5, 0, ?, ?, 'Deneme')`,
  );
  link.run('x1', 'q:1:2', 0.5, 0, '{"subtype":"alim"}');
  link.run('x2', 'q:1:2', 0.4, 0, '{"subtype":"sozluksel"}');
  link.run('x3', 'q:1:3', 0.3, 1, '{"subtype":"alim"}');
  addMeal(core, { meal: 'elmalili', sure: 1, ayet: 1, text: 'Deneme meal bir, iki.' });
  // Long enough to be cut in a row.
  addMeal(core, { meal: 'elmalili-sade', sure: 1, ayet: 1, text: LONG });
}

beforeAll(() => {
  core = syntheticCore();
  attachWords(core);
  fillLinks();
  const usual = { ...window, fontScale: 1 };
  Dimensions.set({ window: usual, screen: usual });
});

beforeEach(async () => {
  newDocumentRoot();
  user = await openUserDb();
  opened.push(user);
  const content = {
    ...databasesOf(core.sql).content,
    use: async <R,>(
      refs: readonly unknown[],
      query: (sql: unknown, schemas: string[]) => Promise<R>,
    ) => {
      await held;
      return query(
        core.sql,
        refs.map(() => WORD_SCHEMA),
      );
    },
  };
  mockGate.databases = { content, device: {}, user } as unknown as Databases;
  held = null;
  mockPack.words = true;
  mockEnv.flavor = 'dev';
  kvStorage.removeItem(KV_KEYS.readingPosition);
  useReader.setState({
    page: null,
    unit: 'sayfa',
    place: null,
    tab: 'sayfa',
    sheet: null,
    study: null,
    jump: null,
    returnStack: [],
    warning: null,
    selecting: false,
    from: null,
    selection: null,
    notice: null,
    openWordCard,
  });
  useFocusMode.setState({ hidden: false });
  useSettings.setState(DEFAULT_SETTINGS);
  mockCopy.mockReset();
  mockCopy.mockResolvedValue(true);
  sheetCalls.dismiss.length = 0;
  sheetCalls.resize.length = 0;
  scrollTo.mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
  mockGate.databases = null;
});

afterAll(() => {
  Dimensions.set({ window, screen: window });
  for (const each of opened) each.$client.closeSync();
  removeDocumentRoots();
});

async function open() {
  const router = await renderRouter('./src/app', { initialUrl: '/oku' });
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT));
  await screen.findByTestId('sayfa-icerik-1');
  return router;
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const sheetProps = () => screen.getByTestId('true-sheet').props.sheet as Record<string, unknown>;
const drag = (index: number) =>
  act(() => (sheetProps().onDetentChange as (event: object) => void)({ nativeEvent: { index } }));
const rowsOf = (group: string) =>
  within(screen.getByTestId(`baglanti-grup-${group}`)).getAllByTestId(
    /^baglanti-(q|meal:elmalili):[0-9]+:[0-9]+$/,
  );
const title = () => textOf(within(screen.getByTestId('alt-sayfa-baslik')).getByRole('header'));

async function openCard(word = 'q:1:1:1') {
  await press(`kelime-${word}`);
  await screen.findByTestId('kelime-karti-arapca');
}

async function openPanel() {
  await openCard();
  await press('kelime-nerede');
  await screen.findByTestId('baglanti-grup-kuran');
}

describe('the word card', () => {
  it('shows the word, its place, its meaning, its root and its lemma', async () => {
    await open();
    await openCard();
    expect(sheetProps().detents).toEqual([0.4, 0.9]);
    expect(sheetProps().initialDetentIndex).toBe(0);
    expect(sheetProps().dimmed).toBe(false);
    expect(title()).toBe('Kelime kartı');
    expect(textOf(screen.getByTestId('kelime-karti-arapca'))).toBe('Deneme');
    expect(textOf(screen.getByTestId('kelime-karti-konum'))).toBe('Deneme A 1 · 1. kelime');
    expect(textOf(screen.getByTestId('kelime-karti-anlam'))).toBe('Deneme anlam');
    expect(screen.getByTestId('kelime-karti-rozet')).toBeOnTheScreen(); // not approved, outside public
    expect(textOf(screen.getByTestId('kelime-karti-kok'))).toContain(ROOT);
    expect(textOf(screen.getByTestId('kelime-karti-kok'))).toContain('32 yerde');
    expect(textOf(screen.getByTestId('kelime-karti-lemma'))).toContain(`${LEMMA}isim · mecrûr`);
    expect(screen.queryByTestId('baglanti-paneli')).toBeNull();
  });

  it('shows no meaning that is not approved in public', async () => {
    mockEnv.flavor = 'public';
    await open();
    await openCard();
    expect(textOf(screen.getByTestId('kelime-karti-anlam'))).toBe('Anlam henüz onaylanmadı');
    expect(screen.queryByTestId('kelime-karti-rozet')).toBeNull();
  });

  it('works without the word pack, and the panel offers it', async () => {
    mockPack.words = false;
    const router = await open();
    await openCard();
    expect(textOf(screen.getByTestId('kelime-karti-konum'))).toBe('Deneme A 1 · 1. kelime');
    for (const id of ['kelime-karti-anlam', 'kelime-karti-kok', 'kelime-karti-lemma']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByTestId('kelime-kok-incele')).toBeNull();

    await press('kelime-nerede');
    // The links of core and the meal are there all the same.
    await screen.findByTestId('baglanti-q:1:2');
    expect(screen.getByTestId('baglanti-grup-meal')).toBeOnTheScreen();
    expect(screen.getByTestId('baglanti-paket-yok')).toBeOnTheScreen();
    await press('baglanti-paket-indir');
    expect(router.getPathname()).toBe('/ayarlar/depolama');
  });

  it('copies the word with its address', async () => {
    await open();
    await openCard();
    await press('kelime-kopyala');
    await waitFor(() => expect(mockCopy).toHaveBeenCalledWith('Deneme\nDeneme A 1, 1. kelime'));
    expect(textOf(screen.getByTestId('kelime-karti-bildirim'))).toBe('Kopyalandı.');
  });

  it('shows no word whose text does not match the content', async () => {
    await open();
    const set = core.db.prepare(`UPDATE quran_word SET text_uthmani = ? WHERE anchor = 'q:1:7:2'`);
    set.run('Baska');
    try {
      await press('kelime-q:1:7:2');
      await screen.findByTestId('kelime-karti-hata');
      expect(screen.queryByTestId('kelime-karti-arapca')).toBeNull();
    } finally {
      set.run('kelime');
    }
  });

  it('shows a skeleton while the content is slow', async () => {
    await open();
    let release = () => {};
    held = new Promise((resolve) => (release = resolve));
    await press('kelime-q:1:1:1');
    await screen.findByTestId('kelime-karti-iskelet');
    await act(async () => release());
    await screen.findByTestId('kelime-karti-arapca');
  });

  it('keeps the word above the sheet', async () => {
    await open();
    const page = screen.getByTestId('sayfa-kaydirici-1');
    await fireEvent(page, 'layout', layoutOf(WIDTH, HEIGHT));
    // One word on a line: the second surah starts far below the middle.
    let y = 0;
    for (const node of within(page).getAllByTestId(/^(akis|besmele)-q:[0-9]+:[0-9]+$/)) {
      const lines = linesOf(textOf(node), 1, 40);
      await fireEvent(node, 'textLayout', { nativeEvent: { lines } });
      await fireEvent(
        screen.getByTestId(`${String(node.props.testID)}-kap`),
        'layout',
        layoutOf(WIDTH, lines.length * 40, y),
      );
      y += lines.length * 40;
    }
    scrollTo.mockClear();
    await openCard('q:2:3:1');
    await waitFor(() => expect(scrollTo).toHaveBeenCalled());
    const [to] = scrollTo.mock.calls.at(-1) as [{ y: number }];
    expect(to.y).toBeGreaterThan(0);
  });
});

describe('the panel', () => {
  it('grows from the card, shrinks back to it and grows again', async () => {
    await open();
    await openPanel();
    expect(sheetCalls.resize).toEqual([1]);
    expect(title()).toBe('Bağlantılar');
    expect(textOf(screen.getByTestId('baglanti-ozet'))).toBe('Deneme A 1, 1. kelime');
    await drag(0);
    expect(await screen.findByTestId('kelime-karti')).toBeOnTheScreen();
    await drag(1);
    expect(await screen.findByTestId('baglanti-paneli')).toBeOnTheScreen();
  });

  it('lists each target once, with two reasons and the number of the others', async () => {
    await open();
    await openPanel();
    const row = screen.getByTestId('baglanti-q:1:2');
    expect(textOf(row)).toContain(`aynı kelime ${LEMMA}`);
    expect(textOf(row)).toContain('+1');
    expect(textOf(row)).toContain('doğrulanmış sözlük');
    expect(row.props.accessibilityLabel).toContain('Deneme A 2. aynı kelime');
    expect(screen.getAllByTestId('baglanti-q:1:2')).toHaveLength(1);
    expect(textOf(screen.getByTestId('baglanti-meal:elmalili:1:1'))).toContain('âyetin meali');
  });

  it('shows three rows of a group and twenty more with each press, the folded ones apart', async () => {
    await open();
    await openPanel();
    expect(rowsOf('kuran')).toHaveLength(3);
    await press('baglanti-tumu-kuran');
    expect(rowsOf('kuran')).toHaveLength(23);
    await press('baglanti-tumu-kuran');
    expect(rowsOf('kuran')).toHaveLength(31);
    expect(screen.queryByTestId('baglanti-tumu-kuran')).toBeNull();
    expect(screen.queryByTestId('baglanti-q:1:3')).toBeNull();
    await press('baglanti-katli-kuran');
    expect(screen.getByTestId('baglanti-q:1:3')).toBeOnTheScreen();
  });

  it('lists the meal of the shown translation only, with its badge', async () => {
    await open();
    await openPanel();
    expect(screen.getByTestId('baglanti-meal:elmalili:1:1-rozet')).toBeOnTheScreen();
    expect(screen.getByTestId('baglanti-meal:elmalili:1:1').props.accessibilityLabel).toContain(
      'doğrulanmamış',
    );
    expect(screen.queryByTestId('baglanti-meal:elmalili-sade:1:1')).toBeNull();
    // A unit of core is approved and has no badge.
    expect(screen.queryByTestId('baglanti-q:1:2-rozet')).toBeNull();

    await act(() => useSettings.setState({ mealId: 'elmalili-sade' }));
    await screen.findByTestId('baglanti-meal:elmalili-sade:1:1');
    expect(screen.queryByTestId('baglanti-meal:elmalili:1:1')).toBeNull();
  });

  it('opens a meal row in place in the mushaf form, where no meal is on the screen', async () => {
    useSettings.setState({ readingLayout: 'mushaf', mealId: 'elmalili-sade' });
    await open();
    await openPanel();
    const row = 'baglanti-meal:elmalili-sade:1:1';
    const shown = () => textOf(screen.getByTestId(`${row}-metin`));
    expect(shown()).not.toBe(LONG);

    await press(row);
    expect(shown()).toBe(LONG);
    expect(screen.getByTestId(row).props.accessibilityState).toEqual({ expanded: true });
    expect(sheetCalls.dismiss).toHaveLength(0);
    expect(useReader.getState()).toMatchObject({ sheet: 'kelime', jump: null, returnStack: [] });
    await press(row);
    expect(shown()).not.toBe(LONG);
  });

  it('makes no button of a meal row that is whole and cannot jump', async () => {
    useSettings.setState({ readingLayout: 'mushaf' });
    await open();
    await openPanel();
    const row = screen.getByTestId('baglanti-meal:elmalili:1:1');
    expect(row.props.accessibilityRole).toBeUndefined();
    await press('baglanti-meal:elmalili:1:1');
    expect(sheetCalls.dismiss).toHaveLength(0);
  });

  it('goes back to the card with its button, and keeps the steps', async () => {
    await open();
    await openPanel();
    await press('baglanti-karta');
    expect(await screen.findByTestId('kelime-karti')).toBeOnTheScreen();
    expect(sheetCalls.resize).toEqual([1, 0]);
    await press('kelime-nerede');
    expect(await screen.findByTestId('baglanti-paneli')).toBeOnTheScreen();
  });

  it('is small again for a word, whatever another sheet was dragged to', async () => {
    await open();
    await press('okuma-ayarlari-ac');
    await drag(1);
    await press('kelime-q:1:1:1');
    expect(sheetCalls.resize).toEqual([0]);
  });

  it('studies the root and leads back to the word', async () => {
    await open();
    await openCard();
    await press('kelime-kok-incele');
    await screen.findByTestId('baglanti-grup-kuran');
    expect(textOf(screen.getByTestId('baglanti-ozet'))).toBe(`Kök ${ROOT} · Deneme A 1, 1. kelime`);
    await press('baglanti-geri');
    expect(textOf(screen.getByTestId('baglanti-ozet'))).toBe('Deneme A 1, 1. kelime');
    expect(screen.queryByTestId('baglanti-geri')).toBeNull();
  });

  it('jumps to the target of a row and closes the sheet', async () => {
    await open();
    await openPanel();
    await press('baglanti-tumu-kuran');
    await press('baglanti-q:2:10');
    expect(sheetCalls.dismiss).toHaveLength(1);
    await waitFor(() => expect(useReader.getState().page).toBe(2));
    expect(useReader.getState()).toMatchObject({ sheet: null, study: null });
    expect(useReader.getState().place?.anchor).toBe('q:2:10');
  });

  it('can be taken back, and the trail opens the panel that it was made from', async () => {
    await open();
    await openPanel();
    await press('baglanti-tumu-kuran');
    await press('baglanti-q:2:10');
    await waitFor(() => expect(useReader.getState().page).toBe(2));
    expect(useReader.getState().returnStack).toMatchObject([
      { place: { anchor: 'q:1:1' }, page: 1, reason: expect.any(String) },
    ]);
    expect(screen.getByTestId('geri-don-cipi')).toBeOnTheScreen();

    await press('kirinti-gerekce-0');
    await screen.findByTestId('baglanti-grup-kuran');
    expect(useReader.getState()).toMatchObject({ page: 1, sheet: 'kelime', returnStack: [] });
    expect(sheetProps().initialDetentIndex).toBe(1);
    expect(screen.queryByTestId('geri-don-cipi')).toBeNull();
  });
});

describe('from the selection', () => {
  it('opens the panel of two ayahs at the large height', async () => {
    await open();
    await press('secim-ac');
    await press('kelime-q:1:1:1');
    await press('kelime-q:1:2:2');
    expect(screen.queryByTestId('secim-kelime-karti')).toBeNull();
    await press('secim-baglantilar');
    await screen.findByTestId('baglanti-grup-meal');
    expect(sheetProps().initialDetentIndex).toBe(1);
    expect(title()).toBe('Bağlantılar');
    expect(textOf(screen.getByTestId('baglanti-ozet'))).toBe('Deneme A 1 – Deneme A 2');
    expect(screen.queryByTestId('baglanti-karta')).toBeNull();
    // A selection has no card to shrink to.
    await drag(0);
    expect(screen.getByTestId('baglanti-paneli')).toBeOnTheScreen();
  });

  it('opens the card of the one selected word', async () => {
    await open();
    await press('secim-ac');
    await press('kelime-q:1:1:1');
    await press('kelime-q:1:1:1');
    await press('secim-kelime-karti');
    await screen.findByTestId('kelime-karti-arapca');
    expect(sheetProps().initialDetentIndex).toBe(0);
  });
});
