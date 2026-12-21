// Tests for src/lib/flags.ts (A21.5): the matrix of Mobil mimari 10 and the 'paket' rule.
// Jest test files are plain CommonJS for now: the repository has no Jest type declarations (see the A21.5 report).

let mockFlavor = 'dev';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { flavor: mockFlavor } };
    },
  },
}));

function loadFlags(flavor = 'dev') {
  mockFlavor = flavor;
  let loaded;
  jest.isolateModules(() => {
    loaded = require('../src/lib/flags');
  });
  return loaded;
}

// Written out here on purpose: the test must not read its expectations from the module under test.
// 'paket' = open only when the pack behind the flag is visible (isPackVisible).
const EXPECTED = {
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

describe('flags.ts', () => {
  const { isFlagEnabled, isFlagPackVisible } = loadFlags();

  it.each(
    Object.entries(EXPECTED).flatMap(([flag, rules]) =>
      Object.keys(rules).map((flavor) => [flag, flavor]),
    ),
  )('%s in the %s build', (flag, flavor) => {
    const rule = EXPECTED[flag][flavor];
    const asked = [];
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

  it("until A23 no pack is visible: every 'paket' flag is closed by default", () => {
    expect(isFlagPackVisible('mushafA', 'dev')).toBe(false);
    for (const flavor of ['dev', 'internal', 'public']) {
      for (const flag of ['mushafA', 'mushafB', 'kelimeKok']) {
        expect(isFlagEnabled(flag, { flavor })).toBe(false);
      }
    }
  });

  it('defaults to the flavor of the app', () => {
    expect(loadFlags('dev').isFlagEnabled('gelistiriciMenusu')).toBe(true);
    expect(loadFlags('internal').isFlagEnabled('gelistiriciMenusu')).toBe(true);
    expect(loadFlags('public').isFlagEnabled('gelistiriciMenusu')).toBe(false);
    expect(loadFlags('public').isFlagEnabled('tasarimVitrini')).toBe(false);
    expect(loadFlags('dev').isFlagEnabled('hesapVeSenkron')).toBe(false);
  });
});
