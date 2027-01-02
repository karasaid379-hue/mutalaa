// Tests for the route tree (A21.3): the real files of src/app, drawn with expo-router/testing-library.
import { beforeEach, describe, expect, it } from '@jest/globals';
import { fireEvent, renderRouter, screen, testRouter, within } from 'expo-router/testing-library';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Dimensions, StyleSheet } from 'react-native';

import { mockEnv, mockGate } from './router-setup';

import type { DeviceDb } from '../src/db/device';
import { scrubBreadcrumb } from '../src/lib/telemetry/scrub';
import { TAB_LABEL_MAX_SCALE } from '../src/lib/ui';
import { databasesOf, noQuran } from './support/quran-core';

const APP_DIR = './src/app';

/** Every route of Mobil ekranlar 2 that A21 builds, with an address and the screen it draws. */
const ROUTES: readonly (readonly [string, string, string])[] = [
  ['index.tsx', '/', 'ekran-oku'],
  // Every path that no other route takes: not found, or the deep link of an anchor (test/reader-chain.test.tsx).
  ['[...capa].tsx', '/boyle/bir/adres/yok', 'ekran-bulunamadi'],
  ['onboarding/index.tsx', '/onboarding', 'ekran-tanitim'],
  ['(tabs)/oku/index.tsx', '/oku', 'ekran-oku'],
  ['(tabs)/oku/fihrist.tsx', '/oku/fihrist', 'ekran-fihrist'],
  ['(tabs)/oku/tefsir/[sure]/[ayet].tsx', '/oku/tefsir/2/255', 'ekran-tefsir'],
  ['(tabs)/kutuphane/index.tsx', '/kutuphane', 'ekran-kutuphane'],
  ['(tabs)/kutuphane/tefsir/index.tsx', '/kutuphane/tefsir', 'ekran-tefsir-icindekiler'],
  ['(tabs)/kutuphane/tefsir/[sure]/[ayet].tsx', '/kutuphane/tefsir/2/255', 'ekran-tefsir'],
  ['(tabs)/kutuphane/hadis/index.tsx', '/kutuphane/hadis', 'ekran-hadis-koleksiyonlar'],
  [
    '(tabs)/kutuphane/hadis/[koleksiyon]/index.tsx',
    '/kutuphane/hadis/deneme',
    'ekran-hadis-kitaplar',
  ],
  ['(tabs)/kutuphane/hadis/[koleksiyon]/[no].tsx', '/kutuphane/hadis/deneme/1', 'ekran-hadis'],
  ['(tabs)/kutuphane/risale/index.tsx', '/kutuphane/risale', 'ekran-risale-kitaplar'],
  [
    '(tabs)/kutuphane/risale/[kitap]/index.tsx',
    '/kutuphane/risale/deneme',
    'ekran-risale-bolumler',
  ],
  [
    '(tabs)/kutuphane/risale/[kitap]/[...bolum].tsx',
    '/kutuphane/risale/deneme/b-1/b-2',
    'ekran-risale',
  ],
  ['(tabs)/ara/index.tsx', '/ara', 'ekran-ara'],
  ['(tabs)/defterim/index.tsx', '/defterim', 'ekran-defterim'],
  ['(tabs)/defterim/koleksiyon/[id].tsx', '/defterim/koleksiyon/1', 'ekran-koleksiyon'],
  ['(tabs)/defterim/hatim/[id].tsx', '/defterim/hatim/1', 'ekran-hatim'],
  ['(tabs)/ayarlar/index.tsx', '/ayarlar', 'ekran-ayarlar'],
  ['(tabs)/ayarlar/gorunum.tsx', '/ayarlar/gorunum', 'ekran-ayarlar-gorunum'],
  ['(tabs)/ayarlar/okuma.tsx', '/ayarlar/okuma', 'ekran-ayarlar-okuma'],
  ['(tabs)/ayarlar/mushaf.tsx', '/ayarlar/mushaf', 'ekran-ayarlar-mushaf'],
  ['(tabs)/ayarlar/okuyucu.tsx', '/ayarlar/okuyucu', 'ekran-ayarlar-okuyucu'],
  ['(tabs)/ayarlar/depolama/index.tsx', '/ayarlar/depolama', 'ekran-depolama'],
  ['(tabs)/ayarlar/depolama/[packId].tsx', '/ayarlar/depolama/test-paket', 'ekran-depolama-paket'],
  ['(tabs)/ayarlar/ilerleme.tsx', '/ayarlar/ilerleme', 'ekran-ayarlar-ilerleme'],
  [
    '(tabs)/ayarlar/erisilebilirlik.tsx',
    '/ayarlar/erisilebilirlik',
    'ekran-ayarlar-erisilebilirlik',
  ],
  ['(tabs)/ayarlar/kaynaklar.tsx', '/ayarlar/kaynaklar', 'ekran-ayarlar-kaynaklar'],
  ['(tabs)/ayarlar/hakkinda.tsx', '/ayarlar/hakkinda', 'ekran-ayarlar-hakkinda'],
  ['(tabs)/ayarlar/gelistirici/index.tsx', '/ayarlar/gelistirici', 'ekran-gelistirici'],
  ['(tabs)/ayarlar/gelistirici/vitrin.tsx', '/ayarlar/gelistirici/vitrin', 'ekran-vitrin'],
  [
    '(tabs)/ayarlar/gelistirici/veri-katmani.tsx',
    '/ayarlar/gelistirici/veri-katmani',
    'ekran-veri-katmani',
  ],
  [
    '(tabs)/ayarlar/gelistirici/cizim-sinamasi.tsx',
    '/ayarlar/gelistirici/cizim-sinamasi',
    'ekran-cizim-sinamasi',
  ],
  [
    '(tabs)/ayarlar/gelistirici/meal-secimi.tsx',
    '/ayarlar/gelistirici/meal-secimi',
    'ekran-meal-secimi',
  ],
  [
    '(tabs)/ayarlar/gelistirici/baglanti-olcumu.tsx',
    '/ayarlar/gelistirici/baglanti-olcumu',
    'ekran-baglanti-olcumu',
  ],
  ['(tabs)/ayarlar/gelistirici/mushaf-a.tsx', '/ayarlar/gelistirici/mushaf-a', 'ekran-mushaf-a'],
  ['not/[id].tsx', '/not/yeni', 'ekran-not'],
  ['hatim/yeni.tsx', '/hatim/yeni', 'ekran-hatim-yeni'],
];

function routeFiles(directory: string, prefix = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? routeFiles(join(directory, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`],
  );
}

const files = routeFiles(resolve(__dirname, '../src/app'));

/** A device.db without a pack, for the screens that ask for one. */
const noPacks = {
  select: () => ({ from: () => ({ where: () => ({ get: () => undefined }) }) }),
} as unknown as DeviceDb;

beforeEach(() => {
  mockEnv.flavor = 'dev';
  // The showcase reads page 1 of the reader.
  mockGate.databases = { ...databasesOf(noQuran), device: noPacks };
});

describe('route tree', () => {
  it('has exactly the routes of the list, next to the layouts', () => {
    expect(files.filter((file) => !file.endsWith('_layout.tsx')).sort()).toEqual(
      ROUTES.map(([file]) => file).sort(),
    );
    expect(files.filter((file) => file.endsWith('_layout.tsx')).sort()).toEqual([
      '(tabs)/_layout.tsx',
      '(tabs)/ayarlar/_layout.tsx',
      '(tabs)/defterim/_layout.tsx',
      '(tabs)/kutuphane/_layout.tsx',
      '(tabs)/oku/_layout.tsx',
      '_layout.tsx',
    ]);
  });

  it.each(ROUTES)('%s is drawn at %s', async (_file, address, testID) => {
    await renderRouter(APP_DIR, { initialUrl: address });
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
  });

  it('keeps every part of every route path in the telemetry allow list', () => {
    for (const file of files) {
      const path = file.replace(/\.tsx$/, '').replace(/(^|\/)_layout$/, '');
      const kept = scrubBreadcrumb({ category: 'navigation', data: { from: path, to: path } });
      expect(kept?.data).toEqual({ from: path, to: path });
    }
  });
});

describe('tabs', () => {
  const TABS = [
    ['sekme-oku', 'Oku'],
    ['sekme-kutuphane', 'Kütüphane'],
    ['sekme-ara', 'Ara'],
    ['sekme-defterim', 'Defterim'],
    ['sekme-ayarlar', 'Ayarlar'],
  ] as const;

  it('has five tabs with Turkish labels, in order', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/oku' });
    const tabs = screen.getAllByTestId(/^sekme-/);
    expect(tabs.map((tab) => tab.props.testID)).toEqual(TABS.map(([testID]) => testID));
    // Jest runs as iOS, which draws tabs as buttons: the name says the place of the tab.
    for (const [index, [testID, label]] of TABS.entries()) {
      expect(screen.getByTestId(testID)).toHaveAccessibleName(
        `${label}, sekme ${index + 1}, toplam ${TABS.length}`,
      );
    }
  });

  it('draws an icon next to every label', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/oku' });
    for (const [testID] of TABS) {
      const icons = screen.getByTestId(testID).queryAll((node) => node.type === 'RNSVGSvgView');
      expect(icons.length).toBeGreaterThan(0);
    }
  });

  it('marks the chosen tab by shape, not by colour alone', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/ara' });
    const shown = TABS.map(([testID]) => {
      const [bar] = screen
        .getByTestId(testID)
        .queryAll((node) => node.props.testID === 'gosterge-sekme');
      // The navigator draws the focused state on every tab and hides it on the ones not chosen.
      let layer = bar!.parent;
      while (layer && StyleSheet.flatten(layer.props.style)?.opacity === undefined) {
        layer = layer.parent;
      }
      return [testID, StyleSheet.flatten(layer!.props.style).opacity];
    });
    expect(shown).toEqual(TABS.map(([testID]) => [testID, testID === 'sekme-ara' ? 1 : 0]));
  });

  it('switches between the tabs', async () => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/oku' });
    await fireEvent.press(screen.getByTestId('sekme-ara'));
    expect(router.getPathname()).toBe('/ara');
    expect(screen.getByTestId('ekran-ara')).toBeOnTheScreen();
  });

  it('draws labels of at least 12 sp that grow with the font size and are never split', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/oku' });
    expect(TAB_LABEL_MAX_SCALE).toBeGreaterThan(1);
    expect(TAB_LABEL_MAX_SCALE).toBeLessThanOrEqual(2);
    for (const [testID, label] of TABS) {
      const text = within(screen.getByTestId(testID)).getByText(label);
      expect(StyleSheet.flatten(text.props.style).fontSize).toBeGreaterThanOrEqual(12);
      // Every label is one word: on one line and drawn smaller where it does not fit, not broken in two.
      expect(text.props.numberOfLines).toBe(1);
      expect(text.props.adjustsFontSizeToFit).toBe(true);
      expect(text.props.maxFontSizeMultiplier).toBe(TAB_LABEL_MAX_SCALE);
      expect(text.props.allowFontScaling).not.toBe(false);
    }
  });

  it.each([
    [1, 50],
    [2, 62],
  ])('makes room for icons and labels at a font scale of %d', async (fontScale, height) => {
    const window = Dimensions.get('window');
    Dimensions.set({ window: { ...window, fontScale }, screen: { ...window, fontScale } });
    try {
      await renderRouter(APP_DIR, { initialUrl: '/oku' });
      const [list] = screen.container.queryAll((node) => node.props.role === 'tablist');
      const bar = StyleSheet.flatten(list!.parent!.props.style);
      expect(Number(bar.height) - Number(bar.paddingBottom)).toBe(height);
    } finally {
      Dimensions.set({ window, screen: window });
    }
  });
});

describe('a path that is not there', () => {
  it.each([
    ['bulunamadi-arada-dene', '/ara', 'ekran-ara'],
    ['bulunamadi-okumaya-don', '/oku', 'ekran-oku'],
  ])('%s goes to %s', async (button, pathname, testID) => {
    const router = await renderRouter(APP_DIR, { initialUrl: '/boyle/bir/adres/yok' });
    await fireEvent.press(screen.getByTestId(button));
    expect(router.getPathname()).toBe(pathname);
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
    // No second set of tabs with a second reader below or above the first one.
    expect(screen.getAllByTestId('ekran-oku', { includeHiddenElements: true })).toHaveLength(1);
  });

  it('has a header for screen readers', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/boyle/bir/adres/yok' });
    expect(screen.getByRole('header', { name: 'Aradığın sayfa bulunamadı.' })).toBeOnTheScreen();
  });
});

describe('root modals', () => {
  it.each(['/not/yeni', '/hatim/yeni'])(
    '%s opens above the tabs and goes back to the reader',
    async (address) => {
      const router = await renderRouter(APP_DIR, { initialUrl: address });
      // Not testRouter.back('/oku'): the router hands the modal's parameters on to the anchor under it.
      await testRouter.back();
      expect(router.getPathname()).toBe('/oku');
      expect(screen.getByTestId('ekran-oku')).toBeOnTheScreen();
    },
  );
});

describe('the close button of the root modals', () => {
  it.each(['/not/yeni', '/hatim/yeni'])('closes %s', async (address) => {
    const router = await renderRouter(APP_DIR, { initialUrl: address });
    const close = screen.getByRole('button', { name: 'Kapat' });
    expect(StyleSheet.flatten(close.props.style)).toMatchObject({ minWidth: 48, minHeight: 48 });
    await fireEvent.press(close);
    expect(router.getPathname()).toBe('/oku');
  });
});

describe('developer route (ME-3)', () => {
  it.each(['dev', 'internal'] as const)(
    'is linked from the settings in a %s build',
    async (flavor) => {
      mockEnv.flavor = flavor;
      const router = await renderRouter(APP_DIR, { initialUrl: '/ayarlar' });
      await fireEvent.press(screen.getByTestId('ayarlar-gelistirici'));
      expect(router.getPathname()).toBe('/ayarlar/gelistirici');
      expect(screen.getByTestId('ekran-gelistirici')).toBeOnTheScreen();
    },
  );

  it('has no row and redirects a direct link in a public build', async () => {
    mockEnv.flavor = 'public';
    const router = await renderRouter(APP_DIR, { initialUrl: '/ayarlar/gelistirici' });
    expect(router.getPathname()).toBe('/ayarlar');
    expect(screen.getByTestId('ekran-ayarlar')).toBeOnTheScreen();
    expect(screen.queryByTestId('ekran-gelistirici')).toBeNull();
    expect(screen.queryByTestId('ayarlar-gelistirici')).toBeNull();
  });
});
