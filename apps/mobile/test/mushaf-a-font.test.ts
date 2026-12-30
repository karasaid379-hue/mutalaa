// The loader of the Mushaf A font (K-59 item 2): one request for all callers, and a new one after an error.
import { beforeEach, expect, it, jest } from '@jest/globals';

const mockLoad = jest.fn<(fonts: Record<string, unknown>) => Promise<void>>();
jest.mock('expo-font', () => ({
  isLoaded: () => false,
  loadAsync: (fonts: Record<string, unknown>) => mockLoad(fonts),
}));

type Loader = typeof import('../src/lib/mushaf-a-font');
let loader: Loader;

beforeEach(() => {
  mockLoad.mockReset();
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loader = require('../src/lib/mushaf-a-font') as Loader;
  });
});

it('asks for the font once, also for two calls at the same time and for later ones', async () => {
  let finish = () => {};
  mockLoad.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  const both = Promise.all([loader.loadMushafAFont(), loader.loadMushafAFont()]);
  finish();
  expect(await both).toEqual([loader.MUSHAF_A_FAMILY, loader.MUSHAF_A_FAMILY]);
  await loader.loadMushafAFont();
  expect(mockLoad).toHaveBeenCalledTimes(1);
  expect(Object.keys(mockLoad.mock.calls[0]![0])).toEqual([loader.MUSHAF_A_FAMILY]);
});

it('gives the error to every caller of the request, and the next call tries again', async () => {
  mockLoad.mockRejectedValueOnce(new Error('Deneme hatasi')).mockResolvedValue(undefined);
  const results = await Promise.allSettled([loader.loadMushafAFont(), loader.loadMushafAFont()]);
  expect(results.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
  expect(mockLoad).toHaveBeenCalledTimes(1);
  await expect(loader.loadMushafAFont()).resolves.toBe(loader.MUSHAF_A_FAMILY);
  expect(mockLoad).toHaveBeenCalledTimes(2);
});
