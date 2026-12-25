// Tests for src/lib/flags.ts (A21.5): the matrix of Mobil mimari 10 and the 'paket' rule.
import { describe, expect, it, jest } from '@jest/globals';

import type { Flavor } from '../src/lib/env';
import type { FlagName } from '../src/lib/flags';

let mockFlavor: Flavor = 'dev';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { flavor: mockFlavor } };
    },
  },
}));

const mockStore = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mockStore.get(key),
    set: (key: string, value: string) => mockStore.set(key, value),
    remove: (key: string) => mockStore.delete(key),
  }),
}));

type FlagsModule = typeof import('../src/lib/flags');

function loadFlags(flavor: Flavor = 'dev'): FlagsModule {
  mockFlavor = flavor;
  let loaded: FlagsModule | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<FlagsModule>('../src/lib/flags');
  });
  return loaded!;
}

const FLAVORS: Flavor[] = ['dev', 'internal', 'public'];

// Written out here on purpose: the test must not read its expectations from the module under test.
// 'paket' = open only when the pack behind the flag is visible (isPackVisible).
const EXPECTED: Record<FlagName, Record<Flavor, boolean | 'paket'>> = {
  mushafA: { dev: 'paket', internal: 'paket', public: 'paket' },
  mushafB: { dev: 'paket', internal: 'paket', public: 'paket' },
  kelimeKok: { dev: 'paket', internal: 'paket', public: 'paket' },
  tecvidRenkleri: { dev: true, internal: false, public: false },
  mealSesi: { dev: true, internal: false, public: false },
  kelimeTakibi: { dev: true, internal: false, public: false },
  hesapVeSenkron: { dev: false, internal: false, public: false },
  tasarimVitrini: { dev: true, internal: true, public: false },
  gelistiriciMenusu: { dev: true, internal: true, public: false },
};

const CASES = (Object.keys(EXPECTED) as FlagName[]).flatMap((flag) =>
  FLAVORS.map((flavor): [FlagName, Flavor] => [flag, flavor]),
);

describe('flags.ts', () => {
  const { isFlagEnabled, isFlagPackVisible } = loadFlags();

  it.each(CASES)('%s in the %s build', (flag, flavor) => {
    const rule = EXPECTED[flag][flavor];
    const asked: [FlagName, Flavor][] = [];
    const enabled = isFlagEnabled(flag, {
      flavor,
      packVisible: (askedFlag, askedFlavor) => {
        asked.push([askedFlag, askedFlavor]);
        return true;
      },
    });
    if (rule === 'paket') {
      // The answer comes from the pack visibility function, which is asked once, with the flag and the flavor.
      expect(enabled).toBe(true);
      expect(asked).toEqual([[flag, flavor]]);
    } else {
      // A plain true or false never asks the pack visibility function.
      expect(enabled).toBe(rule);
      expect(asked).toEqual([]);
    }
  });

  it("a 'paket' flag follows the pack visibility function", () => {
    expect(isFlagEnabled('mushafA', { flavor: 'public', packVisible: () => false })).toBe(false);
    expect(isFlagEnabled('mushafA', { flavor: 'public', packVisible: () => true })).toBe(true);
  });

  it("a 'paket' flag is closed until an accepted manifest of the build type lists its pack", () => {
    const flags = ['mushafA', 'mushafB', 'kelimeKok'] as const;
    const open = () => flags.filter((flag) => isFlagEnabled(flag, { flavor: 'dev' }));
    expect(open()).toEqual([]);
    const packs = ['core', 'mushaf-a-cuz-30', 'kelime-kok'].map((pack_id) => ({ pack_id }));
    mockStore.set(
      'paketler.manifest',
      JSON.stringify({ manifest: { flavor: 'dev', generated_at: '2026-12-01T00:00:00Z', packs } }),
    );
    expect(open()).toEqual(['mushafA', 'kelimeKok']);
    expect(isFlagPackVisible('mushafA', 'public')).toBe(false);
    mockStore.set('paketler.manifest', 'bozuk');
    expect(open()).toEqual([]);
  });

  it('defaults to the flavor of the app', () => {
    expect(loadFlags('dev').isFlagEnabled('gelistiriciMenusu')).toBe(true);
    expect(loadFlags('internal').isFlagEnabled('gelistiriciMenusu')).toBe(true);
    expect(loadFlags('public').isFlagEnabled('gelistiriciMenusu')).toBe(false);
    expect(loadFlags('public').isFlagEnabled('tasarimVitrini')).toBe(false);
    expect(loadFlags('dev').isFlagEnabled('hesapVeSenkron')).toBe(false);
  });
});
