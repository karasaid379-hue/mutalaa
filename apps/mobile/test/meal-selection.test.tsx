// Tests for the "Meal seçimi" trial (A25.1), drawn by the real route. Whether the system selects in either field is
// not seen here: that is İ-35.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet, useColorScheme } from 'react-native';

import { mockEnv } from './router-setup';

import { readSelection } from '../src/features/dev-tools/meal-selection';
import { texts } from '../src/features/dev-tools/texts';
import { expectReadable } from './readable';

const t = texts.meal;
const ADDRESS = '/ayarlar/gelistirici/meal-secimi';
const VARIANTS = ['salt-okunur', 'klavyesiz'] as const;
/** The word after both characters outside the BMP. */
const WORD = 'durur';
const wordAt = t.metin.indexOf(WORD);

const HIDDEN = { includeHiddenElements: true };

beforeEach(() => {
  mockEnv.flavor = 'dev';
});

const open = () => renderRouter('./src/app', { initialUrl: ADDRESS });

const part = (id: string, name: string) => screen.getByTestId(`meal-secimi-${id}-${name}`, HIDDEN);

/** The event goes to the prop: the testing library sends no event to a TextInput that is not editable. */
async function select(id: string, start: number, end: number) {
  await act(async () =>
    part(id, 'alan').props.onSelectionChange({ nativeEvent: { selection: { start, end } } }),
  );
}

function expectRow(id: string, name: string, label: string, value: string | number) {
  expect(part(id, name)).toHaveTextContent(`${label}: ${value}`, { exact: true });
}

describe('sample text', () => {
  it('is synthetic and holds what the trial needs', () => {
    expect(t.metin.startsWith('Deneme ')).toBe(true);
    expect([...t.metin].some((character) => character.codePointAt(0)! > 0xffff)).toBe(true);
    for (const character of ['İ', 'ı', 'â', '’', '-']) expect(t.metin).toContain(character);
  });
});

describe('reading a selection', () => {
  const text = 'ab \u{1D11E} açık-koyu';

  it('counts code points and widens to whole words', () => {
    expect(readSelection(text, { start: 7, end: 8 })).toEqual({
      from: 6,
      to: 7,
      words: { start: 5, end: 14, text: 'açık-koyu' },
    });
  });

  it('takes the ends in either order', () => {
    expect(readSelection(text, { start: 8, end: 1 }).words).toEqual({
      start: 0,
      end: 14,
      text,
    });
  });

  it('says that an index inside a surrogate pair or outside the text has no position', () => {
    expect(readSelection(text, { start: 4, end: 6 })).toEqual({
      from: 'vekil',
      to: 5,
      words: 'hesaplanamadi',
    });
    expect(readSelection(text, { start: 0, end: text.length + 1 })).toEqual({
      from: 0,
      to: 'disari',
      words: 'hesaplanamadi',
    });
  });

  it('says when there is no word', () => {
    expect(readSelection(text, { start: 3, end: 5 }).words).toBe('yok');
  });
});

describe('meal selection screen', () => {
  it('is linked from the developer screen', async () => {
    const router = await renderRouter('./src/app', { initialUrl: '/ayarlar/gelistirici' });
    await fireEvent.press(screen.getByTestId('meal-secimi-ac'));
    expect(router.getPathname()).toBe(ADDRESS);
    expect(screen.getByTestId('ekran-meal-secimi')).toBeOnTheScreen();
  });

  it('is not reachable in a public build', async () => {
    mockEnv.flavor = 'public';
    const router = await open();
    expect(router.getPathname()).toBe('/ayarlar');
    expect(screen.queryByTestId('ekran-meal-secimi')).toBeNull();
  });

  it('sets up the two variants and hides no context menu', async () => {
    await open();
    expect(part('salt-okunur', 'alan').props).toMatchObject({
      editable: false,
      multiline: true,
      value: t.metin,
    });
    expect(part('salt-okunur', 'alan').props.showSoftInputOnFocus).toBeUndefined();
    expect(part('klavyesiz', 'alan').props).toMatchObject({
      editable: true,
      showSoftInputOnFocus: false,
      multiline: true,
      value: t.metin,
    });
    for (const id of VARIANTS) {
      expect(part(id, 'alan').props.contextMenuHidden).toBeUndefined();
      // A label would be read in place of the text.
      expect(part(id, 'alan').props.accessibilityLabel).toBeUndefined();
    }
  });

  it('keeps the text when something is typed, and counts the attempt', async () => {
    await open();
    await fireEvent.changeText(part('klavyesiz', 'alan'), 'Deneme');
    expect(part('klavyesiz', 'alan').props.value).toBe(t.metin);
    expectRow('klavyesiz', 'degisim', t.degisim, 1);
    expectRow('salt-okunur', 'degisim', t.degisim, 0);
  });

  it.each(VARIANTS)('%s shows the selection in UTF-16, code points and words', async (id) => {
    await open();
    expectRow(id, 'ham', t.ham, t.olayYok);
    expectRow(id, 'olay', t.olay, 0);

    await select(id, wordAt + 1, wordAt + 3);

    // Two surrogate pairs stand before the word.
    const cp = wordAt - 2;
    expect([...t.metin].slice(cp, cp + WORD.length).join('')).toBe(WORD);
    expectRow(id, 'olay', t.olay, 1);
    expectRow(id, 'ham', t.ham, `${wordAt + 1}–${wordAt + 3}`);
    expectRow(id, 'kod-noktasi', t.kodNoktasi, `${cp + 1}–${cp + 3}`);
    expectRow(id, 'aralik', t.aralik, `${cp}–${cp + WORD.length}`);
    expectRow(id, 'metin', t.araliginMetni, WORD);
  });

  it('shows an offset inside a surrogate pair instead of failing', async () => {
    await open();
    const inside = t.metin.indexOf('\u{1D11E}') + 1;
    await select('klavyesiz', inside, inside);
    expectRow('klavyesiz', 'kod-noktasi', t.kodNoktasi, `${t.vekil}–${t.vekil}`);
    expectRow('klavyesiz', 'aralik', t.aralik, t.hesaplanamadi);
    expectRow('klavyesiz', 'metin', t.araliginMetni, t.yok);
  });

  it('shows the focus and the short taps that reach the element around the field', async () => {
    await open();
    expectRow('klavyesiz', 'odak', t.odak, t.yok);
    await fireEvent(part('klavyesiz', 'alan'), 'focus');
    expectRow('klavyesiz', 'odak', t.odak, t.var);
    await fireEvent(part('klavyesiz', 'alan'), 'blur');
    expectRow('klavyesiz', 'odak', t.odak, t.yok);

    await fireEvent.press(part('salt-okunur', 'ust'));
    expectRow('salt-okunur', 'dokunus', t.dokunus, 1);
    expectRow('klavyesiz', 'dokunus', t.dokunus, 0);
  });

  it.each(VARIANTS)('%s shows the two heights and the lines of the twin', async (id) => {
    await open();
    expectRow(id, 'yukseklik', t.alanYuksekligi, t.olculmedi);
    const layout = (height: number) => ({ nativeEvent: { layout: { height } } });
    await fireEvent(part(id, 'alan'), 'layout', layout(280));
    await fireEvent(part(id, 'ikiz'), 'layout', layout(252.04));
    await fireEvent(part(id, 'ikiz'), 'textLayout', { nativeEvent: { lines: [{}, {}, {}] } });
    expectRow(id, 'yukseklik', t.alanYuksekligi, '280 dp');
    expectRow(id, 'ikiz-yukseklik', t.ikizYuksekligi, '252 dp');
    expectRow(id, 'satir', t.ikizSatirlari, 3);
  });

  it('draws the twin like the field, unseen, unread and out of reach of a finger', async () => {
    await open();
    expect(screen.queryByTestId('meal-secimi-salt-okunur-ikiz')).toBeNull();
    const field = StyleSheet.flatten(part('salt-okunur', 'alan').props.style);
    const twin = part('salt-okunur', 'ikiz');
    const { fontFamily, fontSize, lineHeight } = field;
    expect(StyleSheet.flatten(twin.props.style)).toMatchObject({
      fontFamily,
      fontSize,
      lineHeight,
    });
    expect(twin.props.textBreakStrategy).toBe(part('salt-okunur', 'alan').props.textBreakStrategy);
    expect(twin).toHaveTextContent(t.metin, { exact: true });

    const box = () => part('salt-okunur', 'ikiz-kap');
    expect(box().props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
    expect(StyleSheet.flatten(box().props.style)).toMatchObject({
      pointerEvents: 'none',
      opacity: 0,
    });

    await fireEvent.press(part('salt-okunur', 'ikiz-goster'));
    expect(StyleSheet.flatten(box().props.style).opacity).toBe(1);
    expect(screen.queryByTestId('meal-secimi-salt-okunur-ikiz')).toBeNull();
  });

  it('is readable in the dark appearance', async () => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    try {
      await open();
      expectReadable(screen.getByTestId('ekran-meal-secimi'), 'dark');
    } finally {
      jest.mocked(useColorScheme).mockReturnValue('light');
    }
  });
});
