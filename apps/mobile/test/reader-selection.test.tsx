// "Seç", the toolbar and what "Kopyala" and "Paylaş" give (K-58 items 1-4), on the real routes with a synthetic core.
// Page 1 holds q:1:1-7 and q:2:1-3; each ayah is "Deneme kelime".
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
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, Share, StyleSheet } from 'react-native';

import { mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { openUserDb, type UserDb } from '../src/db/user';
import { useReader } from '../src/features/reader';
import { startSelecting, touch, touchEnd } from '../src/features/reader/selection/pick';
import { useSettings } from '../src/features/settings';
import { DEFAULT_SETTINGS } from '../src/features/settings/defaults';
import { useFocusMode } from '../src/lib/focus-mode';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { queryClient } from '../src/lib/query';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { addMeal, databasesOf, syntheticCore, type SyntheticCore } from './support/quran-core';
import { layoutOf, textOf } from './support/reader-events';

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
// The card and the tafsir screen ask which packs are installed: none.
jest.mock('../src/db/device', () => ({ installedPackRow: () => undefined }));

const WIDTH = 360;
const HEIGHT = 600;
const window = Dimensions.get('window');

let core: SyntheticCore;
let user: UserDb;
const opened: UserDb[] = [];
const openWordCard = useReader.getState().openWordCard;

beforeAll(() => {
  core = syntheticCore();
  for (const [sure, ayet, text] of [
    [1, 1, 'Deneme meal bir, iki.'],
    [1, 2, 'İkinci deneme.'],
  ] as const) {
    addMeal(core, { meal: 'elmalili', sure, ayet, text });
  }
  addMeal(core, { meal: 'elmalili-sade', sure: 1, ayet: 1, text: 'Deneme sade meal.' });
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

async function open(layout: 'mushaf' | 'mushaf_meal' = 'mushaf') {
  useSettings.setState({ readingLayout: layout });
  const router = await renderRouter('./src/app', { initialUrl: '/oku' });
  await fireEvent(await screen.findByTestId('sayfa-alani'), 'layout', layoutOf(WIDTH, HEIGHT));
  await screen.findByTestId('sayfa-icerik-1');
  return router;
}

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const word = (anchor: string) => press(`kelime-${anchor}`);
const segments = () => useReader.getState().selection?.segments;
const selected = (testID: string) =>
  screen.getByTestId(testID).props.accessibilityState?.selected === true;

describe('"Seç"', () => {
  it('asks for the start and the end, and marks what is picked', async () => {
    await open();
    await press('secim-ac');
    expect(textOf(screen.getByTestId('secim-ipucu'))).toBe('Başlangıç kelimesine dokun');

    await word('q:1:1:2');
    expect(textOf(screen.getByTestId('secim-ipucu'))).toBe('Bitiş kelimesine dokun');
    expect(selected('kelime-q:1:1:2')).toBe(true);
    expect(screen.queryByTestId('secim-kopyala')).toBeNull();

    await word('q:1:2:1');
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2:1']);
    expect([selected('kelime-q:1:1:1'), selected('kelime-q:1:1:2')]).toEqual([false, true]);
    expect([selected('kelime-q:1:2:1'), selected('kelime-q:1:2:2')]).toEqual([true, false]);
    const style = StyleSheet.flatten(screen.getByTestId('kelime-q:1:2:1').props.style);
    expect(style).toMatchObject({ textDecorationLine: 'underline' }); // not by colour alone
    expect(screen.getByTestId('secim-kopyala')).toBeOnTheScreen();
  });

  it('takes the next press as a new start, and ends with "Vazgeç"', async () => {
    await open();
    await press('secim-ac');
    await word('q:1:1:1');
    await word('q:1:1:2');
    expect(segments()).toEqual(['q:1:1']);
    await word('q:1:3:1');
    expect(segments()).toBeUndefined();
    expect(selected('kelime-q:1:3:1')).toBe(true);

    await press('secim-vazgec');
    expect(screen.queryByTestId('secim-cubugu')).toBeNull();
    expect(useReader.getState()).toMatchObject({ selecting: false, from: null, selection: null });
  });

  it('does not open the word card while it waits, and opens it otherwise', async () => {
    const card = jest.fn<(anchor: string) => void>();
    useReader.setState({ openWordCard: card });
    await open();
    await word('q:1:1:1');
    expect(card).toHaveBeenCalledWith('q:1:1:1');
    await press('secim-ac');
    await word('q:1:1:1');
    expect(card).toHaveBeenCalledTimes(1);
  });

  it('selects the ayah at its end sign, also without "Seç"', async () => {
    await open();
    await press('ayet-sonu-q:1:2');
    expect(segments()).toEqual(['q:1:2']);
    expect(screen.getByTestId('secim-cubugu')).toBeOnTheScreen();
    expect([selected('kelime-q:1:2:1'), selected('kelime-q:1:2:2')]).toEqual([true, true]);
  });

  it('builds the words for a screen reader while it selects, and only then', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
    await open();
    await waitFor(() => expect(screen.queryByTestId('kelime-q:1:1:1')).toBeNull());
    await press('secim-ac');
    await word('q:1:1:1');
    await word('q:1:1:2');
    expect(segments()).toEqual(['q:1:1']);
  });

  it('keeps the selection when the page is turned', async () => {
    await open();
    await press('ayet-sonu-q:1:2');
    await press('sonraki-sayfa');
    expect(segments()).toEqual(['q:1:2']);
  });

  it('refuses more than 50 ayahs and keeps the start', () => {
    startSelecting();
    touch({ kind: 'kuran', point: { sure: 1, ayet: 1, word: 1, words: 2 } });
    touch({ kind: 'kuran', point: { sure: 2, ayet: 44, word: 1, words: 2 } });
    expect(useReader.getState()).toMatchObject({ notice: 'secim.sinir', selection: null });
    expect(useReader.getState().from).not.toBeNull();
    // The end sign as the second end, within the limit.
    touchEnd({ sure: 1, ayet: 3, word: null, words: 2 });
    expect(segments()).toEqual(['q:1:1', 'q:1:2', 'q:1:3']);
  });
});

describe('the actions', () => {
  async function selectTwoAyahs() {
    await open();
    await press('secim-ac');
    await word('q:1:1:2');
    await word('q:1:2:1');
  }

  it('copies the slices of the text, one per line, and the readable address', async () => {
    await selectTwoAyahs();
    await press('secim-kopyala');
    await waitFor(() => expect(mockCopy).toHaveBeenCalled());
    expect(mockCopy).toHaveBeenCalledWith('kelime\nDeneme\nDeneme A 1–2');
    expect(textOf(screen.getByTestId('secim-bildirim'))).toBe('Kopyalandı.');
  });

  it('names the words of one ayah', async () => {
    await open();
    await press('secim-ac');
    await word('q:1:1:2');
    await word('q:1:1:2');
    await press('secim-kopyala');
    await waitFor(() => expect(mockCopy).toHaveBeenCalledWith('kelime\nDeneme A 1, 2. kelime'));
  });

  it('shares one message with a link of this build', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await selectTwoAyahs();
    await press('secim-paylas');
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share).toHaveBeenCalledWith({
      message: 'kelime\nDeneme\nDeneme A 1–2\nmutalaa-dev://q/1/1-2',
    });
    // Closing the dialog is no error.
    expect(screen.queryByTestId('secim-bildirim')).toBeNull();
  });

  it('says when copying fails and keeps the selection', async () => {
    mockCopy.mockRejectedValue(new Error('deneme'));
    await selectTwoAyahs();
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await press('secim-kopyala');
    await waitFor(() =>
      expect(textOf(screen.getByTestId('secim-bildirim'))).toBe('Kopyalanamadı.'),
    );
    expect(said).toHaveBeenCalledWith('Kopyalanamadı.');
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2:1']);
  });

  it('offers the card of the only word of a selected ayah', async () => {
    const one = syntheticCore();
    one.db.exec(
      `DELETE FROM quran_word WHERE anchor = 'q:2:1:2';
       UPDATE unit SET text = replace(text, ' kelime', '') WHERE anchor = 'q:2:1'`,
    );
    mockGate.databases = { ...databasesOf(one.sql, '2000.1.9'), user } as Databases;
    await open();
    await press('ayet-sonu-q:2:1');
    expect(segments()).toEqual(['q:2:1']);
    await fireEvent.press(await screen.findByTestId('secim-kelime-karti'));
    expect(useReader.getState().study).toMatchObject({ word: 'q:2:1:1' });
  });

  it('leaves the preview of the meal out with large letters', async () => {
    const large = { ...window, fontScale: 2 };
    Dimensions.set({ window: large, screen: large });
    try {
      await open();
      await press('ayet-sonu-q:1:2');
      expect(screen.getByTestId('secim-kopyala')).toBeOnTheScreen();
      expect(screen.queryByTestId('secim-meal')).toBeNull();
    } finally {
      const usual = { ...window, fontScale: 1 };
      Dimensions.set({ window: usual, screen: usual });
    }
  });

  it('says when sharing fails and keeps the selection', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('deneme'));
    await selectTwoAyahs();
    await press('secim-paylas');
    await waitFor(() =>
      expect(textOf(screen.getByTestId('secim-bildirim'))).toBe('Paylaşılamadı.'),
    );
    expect(segments()).toEqual(['q:1:1:2', 'q:1:2:1']);
  });

  it('opens the tafsir of the first selected ayah', async () => {
    const router = await open();
    await press('ayet-sonu-q:1:2');
    await press('secim-tefsir');
    expect(router.getPathname()).toBe('/oku/tefsir/1/2');
  });

  it('shows the first lines of the meal in the mushaf form', async () => {
    await open();
    await press('ayet-sonu-q:1:2');
    const preview = await screen.findByTestId('secim-meal');
    expect(textOf(preview)).toBe('İkinci deneme.');
    expect(preview.props.numberOfLines).toBe(3);
    expect(screen.getByTestId('secim-meal-rozet')).toBeOnTheScreen();
  });
});

describe('the meal', () => {
  it('is selected by its words and copied with the name of the translation', async () => {
    await open('mushaf_meal');
    await press('sekme-meal');
    await screen.findByTestId('meal-q:1:1');
    await press('secim-ac');
    // "Deneme meal bir, iki." — meal at 7, bir at 12.
    await press('meal-q:1:1-7');
    await press('meal-q:1:1-12');
    expect(segments()).toEqual(['meal:elmalili:1:1@7-15']);
    expect(selected('meal-q:1:1-7')).toBe(true);
    expect(selected('meal-q:1:1-0')).toBe(false);
    expect(screen.queryByTestId('secim-meal')).toBeNull(); // the meal is on the screen

    await press('secim-kopyala');
    await waitFor(() =>
      expect(mockCopy).toHaveBeenCalledWith('meal bir\nElmalılı meali › Deneme A 1'),
    );
  });

  it('drops a selection and a start of a translation that is no longer shown', async () => {
    await open('mushaf_meal');
    await press('sekme-meal');
    await screen.findByTestId('meal-q:1:1');
    await press('secim-ac');
    await press('meal-q:1:1-7');
    await press('meal-q:1:1-12');
    expect(segments()).toEqual(['meal:elmalili:1:1@7-15']);

    await act(() => useSettings.setState({ mealId: 'elmalili-sade' }));
    await waitFor(() => expect(segments()).toBeUndefined());

    // "Deneme sade meal." — sade at 7.
    await screen.findByTestId('meal-q:1:1-7');
    await press('meal-q:1:1-7');
    expect(useReader.getState().from).not.toBeNull();
    await act(() => useSettings.setState({ mealId: 'elmalili' }));
    await waitFor(() => expect(useReader.getState().from).toBeNull());
  });

  it('takes a word of another translation as a new start', () => {
    const point = (meal: string) => ({
      kind: 'meal' as const,
      point: { meal, sure: 1, ayet: 1, text: 'Deneme iki', start: 0, end: 6 },
    });
    startSelecting();
    touch(point('elmalili'));
    touch(point('elmalili-sade'));
    expect(useReader.getState()).toMatchObject({ selection: null, from: point('elmalili-sade') });
  });
});
