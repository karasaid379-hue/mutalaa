// The screen "Mushaf A sınaması" (A26.1), drawn by the real route with a synthetic core. The phone is made up: every
// Text is told that it has a place. What the phone really measures is İ-37.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AppState, StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { mockEnv, mockGate } from './router-setup';

import { SAMPLE_PAGES } from '../src/features/dev-tools/components/MushafASamples';
import * as pagesModule from '../src/features/dev-tools/mushaf-a-pages';
import { texts } from '../src/features/dev-tools/texts';
import { expectReadable } from './readable';
import { databasesOf, noQuran, SURAH_NAME_AR, syntheticCore } from './support/quran-core';
import { layoutOf } from './support/reader-events';

const t = texts.mushafA;
const ADDRESS = '/ayarlar/gelistirici/mushaf-a';

const mockFont = { loaded: false, load: jest.fn<() => Promise<void>>() };
jest.mock('expo-font', () => ({
  ...jest.requireActual<object>('expo-font'),
  isLoaded: () => mockFont.loaded,
  loadAsync: () => mockFont.load(),
}));
const mockCopy = jest.fn<(text: string) => Promise<boolean>>();
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: async () => {},
  deactivateKeepAwake: async () => {},
}));
// One request is shared for the life of the module; each test starts as a new start of the app.
jest.mock('../src/lib/mushaf-a-font', () => {
  const real = jest.requireActual<typeof import('../src/lib/mushaf-a-font')>(
    '../src/lib/mushaf-a-font',
  );
  return {
    ...real,
    isMushafAFontLoaded: () => mockFont.loaded,
    loadMushafAFont: async () => {
      await mockFont.load();
      return real.MUSHAF_A_FAMILY;
    },
  };
});

const core = syntheticCore();

/** A page of the synthetic core: two words in every ayah. Surah 1 has a name there, surah 2 has none. */
const PAGE: pagesModule.PageLine[] = [
  { kind: 'sure_adi', line: 1, sure: 1 },
  {
    kind: 'ayet',
    line: 2,
    words: { firstWord: 'q:1:6:1', lastWord: 'q:1:6:2', startMark: null, nextStartMark: 'q:1:6' },
    centered: false,
    widthMilli: 4200,
    widths: [2000, 2000],
  },
  {
    kind: 'ayet',
    line: 3,
    words: { firstWord: 'q:1:7:1', lastWord: 'q:1:7:2', startMark: 'q:1:6', nextStartMark: null },
    centered: true,
    widthMilli: 6600,
    widths: [1000, 2000, 2000, 1000],
  },
  { kind: 'sure_adi', line: 4, sure: 2 },
  { kind: 'besmele', line: 5, sure: 2 },
];

beforeEach(() => {
  mockEnv.flavor = 'dev';
  mockFont.loaded = false;
  mockFont.load.mockReset().mockResolvedValue(undefined);
  mockCopy.mockReset().mockResolvedValue(true);
  mockGate.databases = databasesOf(core.sql);
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(pagesModule, 'mushafPages').mockReturnValue(Array.from({ length: 604 }, () => PAGE));
});
afterEach(() => {
  jest.restoreAllMocks();
  mockGate.databases = null;
});

const open = async () => {
  const view = await renderRouter('./src/app', { initialUrl: ADDRESS });
  await fireEvent(screen.getByTestId('ekran-mushaf-a'), 'layout', layoutOf(360, 600));
  return view;
};
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const hidden = { includeHiddenElements: true };
const page = () => screen.findByTestId('mushaf-a-sayfa', hidden);
const styleOf = (node: TestInstance) => StyleSheet.flatten(node.props.style) ?? {};

/** Every Text of the page that waits for its place gets one. */
async function layOut() {
  const drawn = await page();
  const waiting = drawn.queryAll((node) => node.type === 'Text' && node.props.onLayout != null);
  for (const node of waiting) {
    if (node.props.onTextLayout != null) {
      await fireEvent(node, 'textLayout', { nativeEvent: { lines: [{ width: 39.5 }] } });
    }
    await fireEvent(node, 'layout', layoutOf(40, 40));
  }
}
/** The two frames after the places. The testing library of the router stops the clock. */
const nextFrame = () => act(async () => jest.advanceTimersByTime(40));

it('is linked from the developer screen', async () => {
  const view = await renderRouter('./src/app', { initialUrl: '/ayarlar/gelistirici' });
  await press('mushaf-a-ac');
  expect(view.getPathname()).toBe(ADDRESS);
});

it('is not reachable in a public build', async () => {
  mockEnv.flavor = 'public';
  const view = await renderRouter('./src/app', { initialUrl: ADDRESS });
  expect(view.getPathname()).toBe('/ayarlar');
  expect(screen.queryByTestId('ekran-mushaf-a')).toBeNull();
});

it('has sections that are buttons of 48 dp, and can be read', async () => {
  await open();
  for (const [id, label] of Object.entries(t.bolum)) {
    const button = screen.getByTestId(`mushaf-a-bolum-${id}`);
    expect(button.props.role).toBe('button');
    expect(button).toHaveAccessibleName(label);
    expect(styleOf(button)).toMatchObject({ minHeight: 48, minWidth: 48 });
  }
  expectReadable(screen.getByTestId('ekran-mushaf-a'), 'light');
});

describe('sample pages', () => {
  const openSamples = async () => {
    await open();
    await press('mushaf-a-bolum-sayfalar');
    return page();
  };

  it('draws the page with the font, hidden from a screen reader', async () => {
    const drawn = await openSamples();
    expect(drawn.props).toMatchObject({
      importantForAccessibility: 'no-hide-descendants',
      accessibilityElementsHidden: true,
    });
    const word = screen.getByTestId('kelime-q:1:6:1', hidden);
    expect(word.props).toMatchObject({ allowFontScaling: false, selectable: false });
    expect(styleOf(word)).toMatchObject({
      fontFamily: 'DigitalKhattOldMadina',
      writingDirection: 'rtl',
      overflow: 'visible',
    });
    expect(styleOf(word.parent!)).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse' });
    expect(screen.getByText(SURAH_NAME_AR, hidden)).toBeOnTheScreen();
    expect(screen.getByText('2. sûre', hidden)).toBeOnTheScreen();
    expect(screen.getByTestId('besmele-2', hidden)).toBeOnTheScreen();
  });

  it('fills a full row and leaves a centered one in the middle', async () => {
    await openSamples();
    const pushed = (id: string) => styleOf(screen.getByTestId(id, hidden)).marginRight;
    // The first item stays at the right edge; the next group takes what is left.
    expect([pushed('kelime-q:1:6:1'), pushed('kelime-q:1:6:2')]).toEqual([undefined, 'auto']);
    const centered = ['ayet-sonu-q:1:6', 'kelime-q:1:7:1', 'kelime-q:1:7:2', 'ayet-sonu-q:1:7'];
    expect(centered.map(pushed)).toEqual(centered.map(() => undefined));
    const row = screen.getByTestId('kelime-q:1:7:1', hidden).parent!;
    expect(styleOf(row)).toMatchObject({ justifyContent: 'center' });
  });

  it('says how long the page took once every item has its place', async () => {
    await openSamples();
    expect(screen.getByTestId('mushaf-a-sayfa-suresi')).toHaveTextContent('Sayfa 1');
    await layOut();
    await nextFrame();
    expect(screen.getByTestId('mushaf-a-sayfa-suresi')).toHaveTextContent(
      /^Sayfa 1 · Çizim [0-9]+ ms$/,
    );
  });

  it('goes to a sample, to the pages beside it and to a typed number', async () => {
    await openSamples();
    const shown = () => screen.getByTestId('mushaf-a-sayfa-suresi');
    expect(screen.getByTestId('mushaf-a-onceki')).toBeDisabled();
    for (const no of SAMPLE_PAGES) {
      expect(screen.getByTestId(`mushaf-a-ornek-${no}`)).toHaveAccessibleName(`Sayfa ${no}`);
    }
    await press('mushaf-a-ornek-577');
    expect(shown()).toHaveTextContent('Sayfa 577');
    await press('mushaf-a-sonraki');
    expect(shown()).toHaveTextContent('Sayfa 578');
    await press('mushaf-a-onceki');
    expect(shown()).toHaveTextContent('Sayfa 577');
    await fireEvent.changeText(screen.getByTestId('mushaf-a-sayfa-no'), '605');
    await press('mushaf-a-sayfa-ac');
    expect(screen.getByText(t.sayfaGecersiz)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('mushaf-a-sayfa-no'), '604');
    await press('mushaf-a-sayfa-ac');
    expect(shown()).toHaveTextContent('Sayfa 604');
    expect(screen.getByTestId('mushaf-a-sonraki')).toBeDisabled();
  });

  it('says so when the pack has no Quran', async () => {
    mockGate.databases = databasesOf(noQuran);
    await open();
    await press('mushaf-a-bolum-sayfalar');
    expect(await screen.findByText(t.veriHata)).toBeOnTheScreen();
  });
});

it('says that the font could not be loaded, and asks again', async () => {
  mockFont.load.mockRejectedValueOnce(new Error('Deneme hatasi'));
  await open();
  await press('mushaf-a-bolum-sayfalar');
  expect(await screen.findByTestId('mushaf-a-hata')).toHaveTextContent(t.fontHata);
  expect(screen.queryByTestId('mushaf-a-sayfa', hidden)).toBeNull();
  await press('mushaf-a-bolum-sayfalar');
  expect(await page()).toBeTruthy();
  expect(screen.queryByTestId('mushaf-a-hata')).toBeNull();
});

describe('runs', () => {
  it('measures the first page with the font, once in a start of the app', async () => {
    await open();
    await press('mushaf-a-ilk-sayfa');
    await layOut();
    await nextFrame();
    expect(screen.getByText(/^İlk sayfa: (GEÇTİ|KALDI) · yazı tipi [0-9]+ ms/)).toBeOnTheScreen();
    expect(screen.getByTestId('mushaf-a-ilk-sayfa')).toBeDisabled();
    expect(screen.getByText(t.ilkSayfaYapildi)).toBeOnTheScreen();
  });

  /** The Quran is three pages long here. */
  const short = () => jest.spyOn(pagesModule, 'mushafPages').mockReturnValue([PAGE, PAGE, PAGE]);

  it('measures page by page to the end and gives a report without text', async () => {
    short();
    await open();
    await press('mushaf-a-bolum-olcum');
    await press('mushaf-a-olc');
    for (const no of [1, 2, 3]) {
      expect(await screen.findByText(`Sayfa ${no} / 3`)).toBeOnTheScreen();
      expect(screen.queryByTestId('mushaf-a-rapor-olcum')).toBeNull();
      expect(screen.getByTestId('kelime-q:1:6:1', hidden).props.onTextLayout).toBeDefined();
      await layOut();
      await nextFrame();
    }
    expect(screen.queryByTestId('mushaf-a-sayfa', hidden)).toBeNull();
    // Every item stands at the same place on this phone, so the order is wrong: 4 pairs on each page.
    expect(screen.getByText('Ölçüm sonucu: KALDI')).toBeOnTheScreen();
    expect(screen.getByText('Satırdaki sıra: KALDI · bozuk 12 / 12')).toBeOnTheScreen();
    await press('mushaf-a-rapor-kopyala-olcum');
    const report = mockCopy.mock.calls[0]![0];
    expect(report).toMatch(/^Mushaf A sınaması\n/);
    expect(report).toMatch(/\nPixelRatio: /);
    expect(report).toMatch(/ {2}q:1:6:1 \(1\/2\): /);
    expect(report).not.toMatch(/[\u0600-\u06FF\u0870-\u08FF\u034F]|Deneme/);
    expect(await screen.findByTestId('mushaf-a-kopya')).toHaveTextContent(t.kopyalandi);
  });

  it('tours all pages twice and says when each tour ended', async () => {
    short();
    await open();
    await press('mushaf-a-dolas');
    for (const [tour, no] of [1, 2].flatMap((each) => [1, 2, 3].map((page) => [each, page]))) {
      expect(await screen.findByText(`${tour}. dolaşım · sayfa ${no} / 3`)).toBeOnTheScreen();
      // Not on a page that is timed: the platform would lay every word out twice.
      expect(screen.getByTestId('kelime-q:1:6:1', hidden).props.onTextLayout).toBeUndefined();
      await layOut();
      await nextFrame();
    }
    expect(screen.getByText(/^1\. dolaşım, bitişi [0-9-]+T/)).toBeOnTheScreen();
    expect(screen.getByText(/^2\. dolaşım, bitişi [0-9-]+T/)).toBeOnTheScreen();
    expect(screen.getAllByText(/^Sayfanın çizilmesi: .* · 3 sayfa · (GEÇTİ|KALDI)$/)).toHaveLength(
      2,
    );
  });

  it('keeps the report of the first page while the tour runs and in another section', async () => {
    await open();
    await press('mushaf-a-ilk-sayfa');
    await layOut();
    await nextFrame();
    await press('mushaf-a-dolas');
    await page();
    expect(screen.getByTestId('mushaf-a-rapor-ilk')).toBeOnTheScreen();
    await press('mushaf-a-bolum-sayfalar');
    await press('mushaf-a-bolum-basarim');
    expect(screen.getByTestId('mushaf-a-rapor-ilk')).toBeOnTheScreen();
  });

  it('stops when the app is left, and says at which page', async () => {
    const listeners: ((state: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener as (state: string) => void);
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
    await open();
    await press('mushaf-a-dolas');
    await layOut();
    await nextFrame();
    expect(await screen.findByText('1. dolaşım · sayfa 2 / 604')).toBeOnTheScreen();
    await act(async () => listeners.forEach((listener) => listener('background')));
    expect(screen.queryByTestId('mushaf-a-ilerleme')).toBeNull();
    expect(screen.getByTestId('mushaf-a-yarim')).toHaveTextContent(
      'Ölçüm 2. sayfada durdu, sonuç yazılmadı. Baştan başlatın.',
    );
  });

  it('does not start any more when it was stopped while the font was loaded', async () => {
    let loaded = () => {};
    mockFont.load.mockReturnValueOnce(new Promise((resolve) => (loaded = () => resolve())));
    await open();
    await press('mushaf-a-ilk-sayfa');
    await press('mushaf-a-bolum-ayrisma');
    await act(async () => loaded());
    expect(screen.queryByTestId('mushaf-a-ilerleme')).toBeNull();
    expect(screen.queryByTestId('mushaf-a-sayfa', hidden)).toBeNull();
  });

  it('gives up a page that never tells its places', async () => {
    await open();
    await press('mushaf-a-dolas');
    await page();
    await act(async () => jest.advanceTimersByTime(20_000));
    expect(screen.getByTestId('mushaf-a-hata')).toHaveTextContent(/^1\. sayfa 20 saniyede/);
    expect(screen.queryByTestId('mushaf-a-ilerleme')).toBeNull();
  });

  it('names the row that does not fit the data', async () => {
    const [head, row] = PAGE as [pagesModule.PageLine, pagesModule.AyahLine];
    jest.spyOn(pagesModule, 'mushafPages').mockReturnValue([[head, { ...row, widths: [2000] }]]);
    await open();
    await press('mushaf-a-bolum-olcum');
    await press('mushaf-a-olc');
    await layOut();
    await nextFrame();
    expect(screen.getByTestId('mushaf-a-hata')).toHaveTextContent(/^1\. sayfanın 2\. satırı/);
  });

  it('can be stopped', async () => {
    await open();
    await press('mushaf-a-dolas');
    await layOut();
    await press('mushaf-a-durdur');
    await nextFrame();
    expect(screen.queryByTestId('mushaf-a-sayfa', hidden)).toBeNull();
    expect(screen.queryByTestId('mushaf-a-rapor-dolasim')).toBeNull();
    expect(screen.getByTestId('mushaf-a-dolas')).toBeEnabled();
  });

  it('stops when the screen is left', async () => {
    await open();
    await press('mushaf-a-dolas');
    await layOut();
    await act(async () => router.push('/ara'));
    await nextFrame();
    await act(async () => router.push(ADDRESS));
    expect(screen.queryByTestId('mushaf-a-ilerleme')).toBeNull();
  });

  it('stops when another section is opened', async () => {
    await open();
    await press('mushaf-a-dolas');
    expect(await screen.findByText('1. dolaşım · sayfa 1 / 604')).toBeOnTheScreen();
    await press('mushaf-a-bolum-ayrisma');
    expect(screen.queryByTestId('mushaf-a-ilerleme')).toBeNull();
    expect(screen.queryByTestId('mushaf-a-sayfa', hidden)).toBeNull();
  });
});

describe('letters that come apart', () => {
  const openForms = async () => {
    await open();
    await press('mushaf-a-bolum-ayrisma');
  };

  it('says that the list is not made yet', async () => {
    jest.spyOn(pagesModule, 'formAnchors').mockReturnValue([]);
    await openForms();
    expect(await screen.findByText(t.ayrismaYok)).toBeOnTheScreen();
  });

  it('draws each word in the size of the page and three times as large', async () => {
    jest.spyOn(pagesModule, 'formAnchors').mockReturnValue(['q:1:2:1', 'q:1:3']);
    await openForms();
    const form = await screen.findByTestId('bicim-q:1:2:1');
    const [small, large] = form
      .queryAll((node) => node.type === 'Text' && node.props.allowFontScaling === false)
      .map((node) => styleOf(node).fontSize as number);
    expect(large! / small!).toBeCloseTo(3);
    expect(screen.getByTestId('bicim-q:1:3')).toBeOnTheScreen();
    expect(screen.getByText('2 / 2 · q:1:3')).toBeOnTheScreen();
  });
});
