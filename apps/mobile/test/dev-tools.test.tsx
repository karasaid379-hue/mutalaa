// Tests for the developer screen (A21.3), drawn by the real route. The native modules are fakes.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StyleSheet, useColorScheme } from 'react-native';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import './router-setup';

import * as empty from '../src/features/dev-tools/empty';
import { ARABIC_SAMPLES } from '../src/features/dev-tools/font-samples';
import { DEV_TOOLS_MARKER } from '../src/features/dev-tools/marker';
import { texts } from '../src/features/dev-tools/texts';
import { FONT_NAMES } from '../src/lib/fonts';
import { expectReadable } from './readable';

const APP_DIR = './src/app';

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => ({
    execAsync: async () => {},
    getFirstAsync: async (source: string) =>
      source.includes('sqlite_version') ? { surum: '3.0.0' } : { adet: 1 },
    closeAsync: async () => {},
  }),
}));
jest.mock('expo-audio', () => ({ createAudioPlayer: () => {} }));
jest.mock('@lodev09/react-native-true-sheet', () => ({ TrueSheet: () => null }));
jest.mock('expo-updates', () => ({ runtimeVersion: 'deneme', channel: null }));

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function open() {
  await renderRouter(APP_DIR, { initialUrl: '/ayarlar/gelistirici' });
}

const row = (id: string) => screen.getByTestId(`denetim-${id}`);

describe('developer screen', () => {
  it('shows one row per module check, its detail in the spoken label', async () => {
    await open();
    await waitFor(() =>
      expect(row('sqlite')).toHaveAccessibleName('SQLite: tamam, SQLite 3.0.0, FTS5'),
    );
    expect(row('mmkv')).toHaveAccessibleName('MMKV: tamam');
    expect(row('audio')).toHaveAccessibleName('expo-audio: tamam');
    expect(row('truesheet')).toHaveAccessibleName('TrueSheet: tamam');
    expect(row('updates')).toHaveAccessibleName(
      'expo-updates: tamam, runtimeVersion: deneme, channel: boş',
    );
    expect(row('updates')).toHaveTextContent(/channel: boş/);
    expect(screen.getByTestId('ekran-gelistirici').props.nativeID).toBe(DEV_TOOLS_MARKER);
  });

  it('marks the animation, the drag and the class names once each has worked', async () => {
    await open();
    expect(row('gesture')).toHaveAccessibleName('Gesture Handler: bekliyor');
    expect(row('nativewind')).toHaveAccessibleName('NativeWind: bekliyor');
    await waitFor(() => expect(row('reanimated')).toHaveAccessibleName('Reanimated: tamam'));

    await act(async () => fireGestureHandler(getByGestureTestId('surukleme')));
    expect(row('gesture')).toHaveAccessibleName('Gesture Handler: tamam');

    await fireEvent(screen.getByTestId('nativewind-kutusu'), 'layout', {
      nativeEvent: { layout: { width: 40, height: 40 } },
    });
    expect(row('nativewind')).toHaveAccessibleName('NativeWind: tamam, 40 x 40');
  });

  it('gives the drag box a minimum size, so that large text fits', async () => {
    await open();
    const style = StyleSheet.flatten(screen.getByTestId('surukleme-kutusu').props.style);
    expect(style).toMatchObject({ minWidth: 160, minHeight: 64 });
    expect(style.width).toBeUndefined();
    expect(style.height).toBeUndefined();
  });

  it('is readable in the dark appearance', async () => {
    jest.mocked(useColorScheme).mockReturnValue('dark');
    try {
      await open();
      expectReadable(screen.getByTestId('ekran-gelistirici'), 'dark');
    } finally {
      jest.mocked(useColorScheme).mockReturnValue('light');
    }
  });

  it('says that Sentry is off and recovers from the error it makes', async () => {
    await open();
    expect(screen.getByText("Sentry: dev'de kapalı (A32/A33)")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('hata-uret'));
    expect(screen.getByTestId('hata-ekran')).toBeOnTheScreen();
    expect(screen.getByTestId('sekme-ayarlar')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('hata-yeniden-dene'));
    expect(screen.getByTestId('ekran-gelistirici')).toBeOnTheScreen();
  });

  it('draws every Arabic fragment on its own, right to left, in every Arabic face', async () => {
    await open();
    const arabic = FONT_NAMES.filter((name) => /^(Amiri|NotoNaskh|Scheherazade)/.test(name));
    expect(arabic.length).toBeGreaterThan(0);
    const expectArabic = (testID: string, text: string) => {
      const element = screen.getByTestId(testID);
      expect(element.children).toEqual([text]);
      expect(element.props.accessibilityLanguage).toBe('ar');
      expect(StyleSheet.flatten(element.props.style).writingDirection).toBe('rtl');
    };
    for (const name of arabic) {
      for (const sample of ARABIC_SAMPLES) {
        expectArabic(`ornek-${name}-${sample.id}`, sample.text);
      }
    }
    expectArabic('ornek-karisik-arapca', ARABIC_SAMPLES[0].text);
    // Every fragment is shown with its source anchor.
    for (const { source } of ARABIC_SAMPLES) {
      expect(screen.getAllByText(source).length).toBeGreaterThanOrEqual(arabic.length);
    }
  });
});

describe('font samples', () => {
  it('are the ar-tz-* records of the test vectors, code point for code point, with their source', () => {
    const vectors = readFileSync(
      resolve(__dirname, '../../../shared/test-vectors/normalize/ar.jsonl'),
      'utf8',
    )
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as { id: string; input: string; note: string })
      .filter((record) => record.id.startsWith('ar-tz-'));
    expect(ARABIC_SAMPLES.map(({ id, text, source }) => ({ id, text, source }))).toEqual(
      vectors.map(({ id, input, note }) => ({
        id,
        text: input,
        source: note.replace('tanzil-uthmani ', ''),
      })),
    );
  });
});

describe('texts of the developer screen', () => {
  it('are composed (NFC), like the other interface texts', () => {
    const all = JSON.stringify(texts);
    expect(all).toBe(all.normalize('NFC'));
  });
});

describe('empty module of a public build', () => {
  it('draws nothing', () => {
    expect(empty.DeveloperScreen()).toBeNull();
    expect(empty.DatabaseScreen()).toBeNull();
    expect(empty.DrawingScreen()).toBeNull();
    expect(empty.SelectionTrialScreen()).toBeNull();
    expect(empty.TimingTrialScreen()).toBeNull();
  });
});
