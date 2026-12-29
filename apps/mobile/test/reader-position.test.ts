// The parts of A24.4 without a screen: pages of the pager, when the place is written, and the stored place itself on
// the real SQL of node:sqlite.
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
import { readingPosition } from '@mutalaa/content-schema/user';
import { loadPageMap, type PageRange } from '@mutalaa/reader-core';

import { openUserDb, type UserDb } from '../src/db/user';
import { indexToPage, pagesOf, pageToIndex } from '../src/features/reader/pager/mapping';
import { createSettle, SETTLE_MS } from '../src/features/reader/pager/settle';
import {
  loadPosition,
  openingPlace,
  savePosition,
  type StoredPosition,
} from '../src/features/reader/reading-position';
import { kvStorage } from '../src/lib/kv';
import { KV_KEYS } from '../src/lib/kv-keys';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';
import { syntheticCore } from './support/quran-core';

jest.mock('react-native-mmkv', () => {
  const records = new Map<string, string>();
  return {
    createMMKV: () => ({
      getString: (key: string) => records.get(key),
      set: (key: string, value: string) => records.set(key, value),
      remove: (key: string) => records.delete(key),
    }),
  };
});
jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));

const mockCapture = jest.fn<(error: unknown, report: { errorKind: string }) => void>();
jest.mock('../src/lib/telemetry', () => ({
  captureError: (error: unknown, report: { errorKind: string }) => mockCapture(error, report),
}));

describe('the pages of the pager', () => {
  it('runs from 604 down to 1 when turned from right to left', () => {
    const pages = pagesOf('rtl');
    expect([pages.length, pages[0], pages.at(-1)]).toEqual([604, 604, 1]);
    expect([pageToIndex(1, 'rtl'), pageToIndex(604, 'rtl')]).toEqual([603, 0]);
  });

  it('runs from 1 up to 604 when turned from left to right', () => {
    const pages = pagesOf('ltr');
    expect([pages.length, pages[0], pages.at(-1)]).toEqual([604, 1, 604]);
    expect([pageToIndex(1, 'ltr'), pageToIndex(604, 'ltr')]).toEqual([0, 603]);
  });

  it.each(['rtl', 'ltr'] as const)('finds the page of every item again (%s)', (direction) => {
    const pages = pagesOf(direction);
    pages.forEach((page, index) => {
      expect(pageToIndex(page, direction)).toBe(index);
      expect(indexToPage(index, direction)).toBe(page);
    });
  });
});

describe('when the place is written', () => {
  const write = jest.fn<(value: string) => void>();
  beforeEach(() => {
    jest.useFakeTimers();
    write.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is a second after it came to rest', () => {
    const settle = createSettle(write);
    settle.move('Deneme a');
    jest.advanceTimersByTime(SETTLE_MS - 1);
    expect(write).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(write.mock.calls).toEqual([['Deneme a']]);
    expect(SETTLE_MS).toBe(1000);
  });

  it('waits with one value only: a new one drops the old one', () => {
    const settle = createSettle(write);
    settle.move('Deneme a');
    jest.advanceTimersByTime(600);
    settle.move('Deneme b');
    jest.advanceTimersByTime(600);
    expect(write).not.toHaveBeenCalled();
    jest.advanceTimersByTime(400);
    expect(write.mock.calls).toEqual([['Deneme b']]);
  });

  it('is at once on a flush, and not again later', () => {
    const settle = createSettle(write);
    settle.flush();
    expect(write).not.toHaveBeenCalled();
    settle.move('Deneme a');
    settle.flush();
    expect(write.mock.calls).toEqual([['Deneme a']]);
    jest.advanceTimersByTime(SETTLE_MS * 2);
    settle.flush();
    expect(write).toHaveBeenCalledTimes(1);
  });
});

describe('the stored place', () => {
  const FIRST: StoredPosition = { anchor: 'q:2:5', offsetRatio: 0.25, view: 'mushaf-c', page: 2 };
  const SECOND: StoredPosition = { anchor: 'q:2:255', offsetRatio: 0, view: 'mushaf-c', page: 26 };

  let user: UserDb;
  let open: UserDb[] = [];

  beforeEach(async () => {
    jest.restoreAllMocks();
    newDocumentRoot();
    user = await openUserDb();
    open.push(user);
    kvStorage.removeItem(KV_KEYS.readingPosition);
    mockCapture.mockReset();
  });
  afterAll(() => {
    for (const each of open) {
      try {
        each.$client.closeSync();
      } catch {
        // A test has closed it already.
      }
    }
    open = [];
    removeDocumentRoots();
  });

  const rows = () => user.select().from(readingPosition).all();
  const copy = () => JSON.parse(kvStorage.getItem(KV_KEYS.readingPosition) ?? 'null') as unknown;

  it('is none at first', () => {
    expect(loadPosition(user)).toBeNull();
  });

  it('is one row of the Quran, changed and not added again', () => {
    savePosition(user, FIRST);
    const [first] = rows();
    savePosition(user, SECOND);
    const after = rows();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ context: 'kuran', ...SECOND, id: first!.id, baseVersion: 0 });
    expect(after[0]!.hlc > first!.hlc).toBe(true);
    expect(loadPosition(user)).toEqual({ anchor: 'q:2:255', offsetRatio: 0, view: 'mushaf-c' });
    expect(copy()).toEqual(SECOND);
  });

  it('is taken from user.db, not from the copy', () => {
    kvStorage.setItem(KV_KEYS.readingPosition, JSON.stringify(SECOND));
    expect(loadPosition(user)).toBeNull();
    savePosition(user, FIRST);
    kvStorage.setItem(KV_KEYS.readingPosition, JSON.stringify(SECOND));
    expect(loadPosition(user)).toMatchObject({ anchor: FIRST.anchor });
  });

  it('is of this device only', () => {
    savePosition(user, FIRST);
    user.update(readingPosition).set({ deviceId: 'deneme-baska-cihaz' }).run();
    expect(loadPosition(user)).toBeNull();
  });

  it('leaves the copy as it was when user.db does not take it', () => {
    expect(savePosition(user, FIRST)).toBe(true);
    user.$client.closeSync();
    expect(savePosition(user, SECOND)).toBe(false);
    expect(copy()).toEqual(FIRST);
    expect(mockCapture).toHaveBeenCalledWith(expect.anything(), { errorKind: 'okuma_konumu' });
  });

  it('is saved when user.db took it, also when the copy did not', () => {
    savePosition(user, FIRST);
    jest.spyOn(kvStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('Deneme hatasi: mmkv');
    });
    expect(savePosition(user, SECOND)).toBe(true);
    expect(copy()).toEqual(FIRST);
    // The next reading makes the copy equal again.
    expect(loadPosition(user)).toMatchObject({ anchor: SECOND.anchor });
    expect(copy()).toEqual(SECOND);
  });

  /** The next reading of user.db fails, once. */
  const failOnce = () =>
    jest.spyOn(user, 'select').mockImplementationOnce(() => {
      throw new Error('Deneme hatasi: user.db');
    });

  it('writes the copy to user.db when the reading failed and there is no row', () => {
    kvStorage.setItem(KV_KEYS.readingPosition, JSON.stringify(SECOND));
    failOnce();
    expect(loadPosition(user)).toMatchObject({ anchor: SECOND.anchor });
    expect(rows()).toEqual([expect.objectContaining(SECOND)]);
  });

  it('takes the row over the copy when the second reading works', () => {
    savePosition(user, FIRST);
    kvStorage.setItem(KV_KEYS.readingPosition, JSON.stringify(SECOND));
    failOnce();
    expect(loadPosition(user)).toMatchObject({ anchor: FIRST.anchor });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject(FIRST);
    expect(copy()).toEqual(FIRST);
  });

  it('keeps the anchor of a record with a view or a ratio it does not know', () => {
    savePosition(user, { ...FIRST, view: 'akis', offsetRatio: 7 });
    expect(loadPosition(user)).toEqual({ anchor: FIRST.anchor, offsetRatio: 7, view: 'akis' });
  });

  it('comes from the copy when user.db cannot be read', () => {
    savePosition(user, FIRST);
    user.$client.closeSync();
    expect(loadPosition(user)).toEqual({ anchor: 'q:2:5', offsetRatio: 0.25, view: 'mushaf-c' });
    kvStorage.setItem(KV_KEYS.readingPosition, 'Deneme');
    expect(loadPosition(user)).toBeNull();
  });
});

describe('where the reader opens', () => {
  let pages: readonly PageRange[];
  beforeAll(async () => {
    const map = await loadPageMap(syntheticCore().sql);
    if (map.state !== 'hazir') throw new Error('Deneme: page map');
    pages = map.pages;
  });

  const START = { page: 1, place: { anchor: 'q:1:1', ratio: 0, view: 'mushaf-c' } };
  const saved = { anchor: 'q:2:255', offsetRatio: 0.5, view: 'mushaf-c' };

  it('is the page of the stored anchor', () => {
    expect(openingPlace(pages, saved)).toEqual({
      page: 26,
      place: { anchor: 'q:2:255', ratio: 0.5, view: 'mushaf-c' },
    });
  });

  it('keeps a ratio of the meal', () => {
    expect(openingPlace(pages, { ...saved, view: 'meal' }).place).toEqual({
      anchor: 'q:2:255',
      ratio: 0.5,
      view: 'meal',
    });
  });

  it('leaves out a ratio of a view that it does not have', () => {
    expect(openingPlace(pages, { ...saved, view: 'akis' }).place).toEqual({
      anchor: 'q:2:255',
      ratio: 0,
      view: 'mushaf-c',
    });
  });

  it('is the start without a place or with an anchor of no ayah', () => {
    expect(openingPlace(pages, null)).toEqual(START);
    expect(openingPlace(pages, { ...saved, anchor: 'Deneme' })).toEqual(START);
    expect(openingPlace(pages, { ...saved, anchor: 'q:2:999' })).toEqual(START);
  });
});
