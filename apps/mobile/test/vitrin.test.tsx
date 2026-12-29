// The design showcase (A22.5): parameters, the three themes, the sizes and the public build.
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { colors, themes, type ColorName } from '@mutalaa/ui-tokens/tokens';
import { wcagContrast } from 'culori';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { mockEnv, mockGate } from './router-setup';

import type { Databases } from '../src/db/open';
import { rows } from '../src/features/vitrin/components/ColorSection';
import { parseParams, SECTIONS } from '../src/features/vitrin/params';
import { texts } from '../src/features/vitrin/texts';
import { NO_PREVIEW, usePreview } from '../src/lib/preview';
import { queryClient } from '../src/lib/query';
import { textStyle } from '../src/lib/ui';
import { databasesOf, noQuran, syntheticCore, type SyntheticCore } from './support/quran-core';

jest.mock('expo-font', () => ({
  ...jest.requireActual<typeof import('expo-font')>('expo-font'),
  // Embedded fonts are loaded at start; Jest has none.
  isLoaded: () => true,
}));

const APP_DIR = './src/app';
const ROUTE = '/ayarlar/gelistirici/vitrin';

const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

/** Lays the content out, as a device does after the first draw. */
async function layOut() {
  const content = screen.getByTestId('ekran-vitrin').queryAll((node) => node.props.onLayout)[0]!;
  await fireEvent(content, 'layout', { nativeEvent: { layout: { width: 360, height: 800 } } });
}

let core: SyntheticCore;
beforeAll(() => {
  core = syntheticCore();
});
afterAll(() => {
  queryClient.clear();
  mockGate.databases = null;
});

beforeEach(() => {
  mockEnv.flavor = 'dev';
  usePreview.setState(NO_PREVIEW);
  // Page 1 of the reader section is read from here.
  queryClient.clear();
  mockGate.databases = databasesOf(core.sql);
});

describe('parameters', () => {
  it('reads the four parameters', () => {
    expect(
      parseParams({ tema: 'gece', boyut: '200', bolum: 'motifler', hareket: 'azalt' }),
    ).toEqual({
      theme: 'gece',
      size: '200',
      section: 'motifler',
      reduceMotion: true,
      controls: true,
      targets: false,
    });
    expect(parseParams({ hedefler: 'acik' }).targets).toBe(true);
  });

  it('leaves out what it does not know', () => {
    expect(parseParams({ tema: 'mavi', boyut: '9', bolum: 'x', hareket: 'hizli' })).toEqual({
      theme: null,
      size: 'varsayilan',
      section: null,
      reduceMotion: false,
      controls: true,
      targets: false,
    });
    expect(parseParams({ tema: ['gece', 'ahar'] }).theme).toBeNull();
  });
});

describe.each(themes)('the showcase in the %s theme', (theme) => {
  it('draws every section and marks itself ready', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?tema=${theme}` });
    for (const section of SECTIONS) {
      expect(screen.getByRole('header', { name: texts.bolum[section] })).toBeOnTheScreen();
    }
    expect(screen.queryByTestId(`vitrin-hazir-${theme}-varsayilan`)).toBeNull();
    await layOut();
    expect(screen.getByTestId(`vitrin-hazir-${theme}-varsayilan`)).toBeOnTheScreen();
    // The mark the screenshot script scrolls to: under the last section, with the same names.
    expect(screen.getByTestId(`vitrin-son-${theme}-varsayilan`)).toBeOnTheScreen();
    const ids = screen.getByTestId('ekran-vitrin').queryAll((node) => Boolean(node.props.testID));
    expect(ids.at(-1)?.props.testID).toBe(`vitrin-son-${theme}-varsayilan`);
    expect(styleOf('rol-govde').color).toBe(colors[theme].metin);
  });
});

// The screenshot script opens the route again and again: each link must start the screen anew.
it('starts again when the link is opened with other parameters', async () => {
  await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?tema=gece&tur=1` });
  await fireEvent.press(screen.getByTestId('tema-kagit'));
  expect(screen.getByTestId('tema-kagit')).toBeChecked();
  await act(async () => router.navigate(`${ROUTE}?tema=gece&tur=2`));
  expect(screen.getByTestId('tema-gece')).toBeChecked();
});

it('switches the frames of the targets on from the link', async () => {
  await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=okuyucu` });
  expect(screen.getByTestId('hedefler')).not.toBeChecked();
  await act(async () => router.navigate(`${ROUTE}?bolum=okuyucu&hedefler=acik`));
  expect(screen.getByTestId('hedefler')).toBeChecked();
});

it('draws only the section of the parameter', async () => {
  await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=motifler` });
  expect(screen.getByRole('header', { name: texts.bolum.motifler })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: texts.bolum.renkler })).toBeNull();
  expect(screen.getByTestId('rozet')).toHaveTextContent('doğrulanmamış');
});

describe('sizes', () => {
  it('draws the roles at their token sizes by default', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=tipografi` });
    expect(styleOf('rol-govde').fontSize).toBe(17);
    expect(styleOf('rol-okuma-tr').fontSize).toBe(18);
    expect(screen.getByTestId('rol-govde').props.allowFontScaling).toBeUndefined();
  });

  it('gives the reading roles step 8 of the slider', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=tipografi&boyut=8` });
    expect(styleOf('rol-okuma-tr').fontSize).toBe(26);
    expect(screen.getByText(/^okuma-ar-kuran · 44\//)).toBeOnTheScreen();
    // The Turkish note is not drawn with the Quran face, which lacks ö, ğ and ı.
    expect(styleOf('rol-okuma-ar-kuran').fontFamily).toBe(textStyle('aciklama').fontFamily);
    expect(styleOf('rol-govde').fontSize).toBe(17);
    await layOut();
    expect(screen.getByTestId('vitrin-hazir-kagit-8')).toBeOnTheScreen();
  });

  it('stands in for a system scale of 2 once, not on top of the system', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=tipografi&boyut=200` });
    for (const [role, size] of [
      ['govde', 17],
      ['okuma-tr', 18],
    ] as const) {
      expect(styleOf(`rol-${role}`).fontSize).toBe(size * 2);
      expect(screen.getByTestId(`rol-${role}`).props.allowFontScaling).toBe(false);
    }
  });
});

describe('controls', () => {
  it('changes the theme', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=tipografi` });
    await fireEvent.press(screen.getByTestId('tema-gece'));
    expect(styleOf('rol-govde').color).toBe(colors.gece.metin);
    expect(usePreview.getState().theme).toBe('gece');
  });

  it('gives the preview back when the showcase loses the screen', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?tema=gece&hareket=azalt` });
    expect(usePreview.getState()).toMatchObject({ theme: 'gece', reduceMotion: true });
    await act(async () => fireEvent.press(screen.getByTestId('sekme-ara')));
    expect(usePreview.getState()).toMatchObject(NO_PREVIEW);
  });

  it('flips the page turn arrows', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=okuyucu` });
    const order = () =>
      screen
        .getByTestId('sayfa-cevirici')
        .queryAll((node) => /sayfa$/.test(String(node.props.testID)))
        .map((node) => node.props.testID);
    expect(order()).toEqual(['onceki-sayfa', 'sonraki-sayfa']);
    await fireEvent.press(screen.getByTestId('yon-sola'));
    expect(order()).toEqual(['sonraki-sayfa', 'onceki-sayfa']);
  });
});

describe('the parts of the reader', () => {
  it('draws the end of an ayah in its states and page 1 of Mod C', async () => {
    const content = {
      ...databasesOf(core.sql).content,
      use: <R,>(_packs: unknown, query: (sql: unknown, schemas: string[]) => Promise<R>) =>
        query(core.sql, []),
    };
    mockGate.databases = { content } as unknown as Databases;
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=okuyucu` });
    expect(await screen.findByTestId('sayfa-icerik-1')).toBeOnTheScreen();
    expect(await screen.findByTestId('kelime-karti-arapca')).toBeOnTheScreen();
    expect(screen.getByTestId('baglanti-meal:elmalili:1:1')).toBeOnTheScreen();
    expect(screen.getByTestId('geri-don-cipi')).toBeOnTheScreen();
    expect(screen.getByTestId('ayet-q:1:1')).toBeOnTheScreen();
    expect(styleOf('isaret-normal').color).toBeUndefined();
    expect(styleOf('isaret-etkin').textDecorationLine).toBe('underline');
    expect(styleOf('isaret-secde').color).toBe(colors.kagit.isaret);
  });

  it('goes on when core holds no Quran', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockGate.databases = databasesOf(noQuran);
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=okuyucu` });
    expect(await screen.findByTestId('sayfa-hata')).toBeOnTheScreen();
    expect(screen.getByTestId('onceki-sayfa')).toBeOnTheScreen();
    await layOut();
    expect(screen.getByTestId('vitrin-hazir-kagit-varsayilan')).toBeOnTheScreen();
    expect(screen.getByTestId('vitrin-son-kagit-varsayilan')).toBeOnTheScreen();
    warn.mockRestore();
  });
});

it('is linked from the developer screen', async () => {
  const router = await renderRouter(APP_DIR, { initialUrl: '/ayarlar/gelistirici' });
  await fireEvent.press(screen.getByTestId('vitrin-ac'));
  expect(router.getPathname()).toBe(ROUTE);
  expect(screen.getByTestId('ekran-vitrin')).toBeOnTheScreen();
});

it('redirects to the settings in a public build', async () => {
  mockEnv.flavor = 'public';
  const router = await renderRouter(APP_DIR, { initialUrl: ROUTE });
  expect(router.getPathname()).toBe('/ayarlar');
  expect(screen.queryByTestId('ekran-vitrin')).toBeNull();
});

describe('screenshot mode', () => {
  it('hides the controls and keeps the section', async () => {
    await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=tipografi&denetim=gizli` });
    expect(screen.queryByTestId('tema-gece')).toBeNull();
    expect(screen.getByTestId('rol-govde')).toBeOnTheScreen();
  });
});

describe.each(themes)('the colour list in the %s theme', (theme) => {
  it('shows every colour of the theme, and no pair below its threshold', () => {
    const listed = rows(theme);
    const named = new Set(listed.flatMap(({ id }) => id.split('-')));
    // The veil is see-through and sits under no text of its own.
    const names = (Object.keys(colors[theme]) as ColorName[]).filter((name) => name !== 'perde');
    expect(names.filter((name) => !named.has(name))).toEqual([]);
    const below = listed.filter(
      ({ on, ground, least }) => least !== null && wcagContrast(on, ground) < least,
    );
    expect(below.map(({ id }) => id)).toEqual([]);
  });
});

it('draws a dialog of the app in the theme, above a navigator that screen readers leave', async () => {
  await renderRouter(APP_DIR, { initialUrl: `${ROUTE}?bolum=bilesenler` });
  const behind = () => screen.getByTestId('pencere-arkasi', { includeHiddenElements: true });
  expect(behind().props.importantForAccessibility).toBe('auto');
  await fireEvent.press(screen.getByTestId('pencere-ac'));
  const around: string[] = [];
  for (let node = screen.getByTestId('pencere').parent; node; node = node.parent) {
    around.push(String(node.props.testID ?? ''));
  }
  // The portal host is inside the view that carries the theme variables, and outside the navigator.
  expect(around).toContain('tema-koku');
  expect(around).not.toContain('pencere-arkasi');
  expect(behind().props.importantForAccessibility).toBe('no-hide-descendants');
  await fireEvent.press(screen.getByTestId('pencere-tamam'));
  expect(behind().props.importantForAccessibility).toBe('auto');
});
