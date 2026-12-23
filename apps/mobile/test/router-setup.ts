// Fakes shared by the tests that draw the real route tree (src/app): MMKV and the build values. Import it first.
import { jest } from '@jest/globals';

export const mockEnv: { flavor: 'dev' | 'internal' | 'public' } = { flavor: 'dev' };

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
  appVersion: '0.0.0',
  manifestUrl: null,
  sentryDsn: null,
}));

jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => {} }),
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true, type: 'WIFI' }),
}));

/** Makes the gate of the data layer fail while it is on. */
export const mockGate = { broken: false };

// The data layer has tests of its own; the screens are drawn without databases.
jest.mock('../src/db/DbGate', () => ({
  DbGate: ({ children }: { children: React.ReactNode }) => {
    const { mockGate: gate } =
      jest.requireActual<typeof import('./router-setup')>('./router-setup');
    if (gate.broken) throw new Error('Deneme hatasi: gate');
    return children;
  },
}));
