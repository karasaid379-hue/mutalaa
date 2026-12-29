// Fakes shared by the tests that draw the real route tree (src/app): MMKV and the build values. Import it first.
import { jest } from '@jest/globals';

import type { Databases } from '../src/db/open';

export const mockEnv: { flavor: 'dev' | 'internal' | 'public'; manifestUrl: string | null } = {
  flavor: 'dev',
  manifestUrl: null,
};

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

jest.mock('../src/lib/env', () => ({
  get flavor() {
    return jest.requireActual<typeof import('./router-setup')>('./router-setup').mockEnv.flavor;
  },
  get manifestUrl() {
    return jest.requireActual<typeof import('./router-setup')>('./router-setup').mockEnv
      .manifestUrl;
  },
  sentryDsn: null,
  // The same table as src/lib/env.ts; env.test.ts holds that one against app.config.ts.
  get linkScheme() {
    const { flavor } =
      jest.requireActual<typeof import('./router-setup')>('./router-setup').mockEnv;
    return { dev: 'mutalaa-dev', internal: 'mutalaa-internal', public: 'mutalaa' }[flavor];
  },
}));

jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true, type: 'WIFI' }),
}));

/** `broken` makes the gate of the data layer fail; `databases` is what the screens below it get. */
export const mockGate: { broken: boolean; databases: Databases | null } = {
  broken: false,
  databases: null,
};

// The data layer has tests of its own; the screens are drawn without databases.
jest.mock('../src/db/DbGate', () => ({
  DbGate: ({ children }: { children: React.ReactNode }) => {
    const { mockGate: gate } =
      jest.requireActual<typeof import('./router-setup')>('./router-setup');
    if (gate.broken) throw new Error('Deneme hatasi: gate');
    return children;
  },
  useDatabases: () =>
    jest.requireActual<typeof import('./router-setup')>('./router-setup').mockGate.databases,
}));
