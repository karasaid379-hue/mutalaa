// The link timing screen of İ-36 (A25.4): it asks 100 times on a new content connection and 100 times on the one in
// use, and says the two times of each. The content is synthetic.
import { afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
// The reader is loaded with the screen; this sets up the native parts that it needs.
import 'expo-router/testing-library';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { mockGate } from './router-setup';

import { ContentDb } from '../src/db/content';
import { LinkTimingScreen } from '../src/features/dev-tools/components/LinkTimingScreen';
import { percentile, sampleAnchors } from '../src/features/dev-tools/link-timing';
import { ThemeProvider } from '../src/lib/theme';
import { textOf } from './support/reader-events';
import { databasesOf, syntheticCore, type SyntheticCore } from './support/quran-core';

jest.mock('expo-clipboard', () => ({ setStringAsync: async () => true }));

let core: SyntheticCore;

beforeAll(() => {
  core = syntheticCore();
});

afterEach(() => {
  jest.restoreAllMocks();
  mockGate.databases = null;
});

it('takes the nearest rank of the values', () => {
  const values = Array.from({ length: 100 }, (_, i) => 100 - i);
  expect([percentile(values, 0.95), percentile(values, 0.5), percentile([7], 0.95)]).toEqual([
    95, 50, 7,
  ]);
  expect(percentile([], 0.95)).toBe(0);
});

it('spreads the sample over the whole Quran', () => {
  const anchors = sampleAnchors();
  expect(anchors).toHaveLength(100);
  expect(new Set(anchors).size).toBe(100);
  expect(anchors[0]).toBe('q:1:1');
  // The last one is near the end of the Quran.
  expect(Number(anchors.at(-1)?.split(':')[1])).toBeGreaterThan(100);
});

describe('the screen', () => {
  it('measures 100 cold and 100 warm queries and says their times', async () => {
    const content = {
      ...databasesOf(core.sql).content,
      use: (_: unknown, query: (sql: unknown, schemas: string[]) => unknown) => query(core.sql, []),
    };
    mockGate.databases = { content } as never;
    const close = jest.fn(async () => {});
    const open = jest
      .spyOn(ContentDb, 'open')
      .mockImplementation(async () => ({ ...content, close }) as unknown as ContentDb);
    const log = jest.spyOn(console, 'info').mockImplementation(() => {});

    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 640 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider preference="kagit">
          <LinkTimingScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByTestId('olcum-baslat'));
    await waitFor(() => expect(screen.getAllByTestId('olcum-sonuc')).toHaveLength(4), {
      timeout: 30_000,
    });
    expect(open).toHaveBeenCalledTimes(100);
    expect(close).toHaveBeenCalledTimes(100);
    expect(screen.getAllByTestId('olcum-sonuc').map(textOf)).toEqual([
      expect.stringMatching(/^Soğuk sorgu: P95 [0-9]+ ms · ortanca [0-9]+ ms$/),
      expect.stringMatching(/^Soğuk görünme: /),
      expect.stringMatching(/^Sıcak sorgu: /),
      expect.stringMatching(/^Sıcak görünme: /),
    ]);
    expect(log).toHaveBeenCalledTimes(4);
  }, 60_000);
});
