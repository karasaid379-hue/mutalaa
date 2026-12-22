// Tests for the developer screen (A21.3), drawn by the real route. The native modules are fakes.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import './router-setup';

import * as empty from '../src/features/dev-tools/empty';
import { ARABIC_SAMPLES } from '../src/features/dev-tools/font-samples';
import { DEV_TOOLS_MARKER } from '../src/features/dev-tools/marker';
import { FONT_NAMES } from '../src/lib/fonts';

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
  it('shows one row per module check', async () => {
    await open();
    await waitFor(() => expect(row('sqlite')).toHaveAccessibleName('SQLite: tamam'));
    expect(row('mmkv')).toHaveAccessibleName('MMKV: tamam');
    expect(row('audio')).toHaveAccessibleName('expo-audio: tamam');
    expect(row('truesheet')).toHaveAccessibleName('TrueSheet: tamam');
    expect(row('updates')).toHaveAccessibleName('expo-updates: tamam');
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
    expect(row('nativewind')).toHaveAccessibleName('NativeWind: tamam');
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

  it('draws the Arabic fragments in every Arabic face', async () => {
    await open();
    const arabic = FONT_NAMES.filter((name) => /^(Amiri|NotoNaskh|Scheherazade)/.test(name));
    for (const name of arabic) {
      expect(screen.getByTestId(`ornek-${name}`)).toHaveTextContent(
        new RegExp(ARABIC_SAMPLES[0].text),
      );
    }
  });
});

describe('font samples', () => {
  it('are the ar-tz-* records of the test vectors, code point for code point', () => {
    const vectors = readFileSync(
      resolve(__dirname, '../../../shared/test-vectors/normalize/ar.jsonl'),
      'utf8',
    )
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as { id: string; input: string })
      .filter((record) => record.id.startsWith('ar-tz-'));
    expect(ARABIC_SAMPLES.map(({ id, text }) => ({ id, text }))).toEqual(
      vectors.map(({ id, input }) => ({ id, text: input })),
    );
  });
});

describe('empty module of a public build', () => {
  it('draws nothing', () => {
    expect(empty.DeveloperScreen()).toBeNull();
  });
});
