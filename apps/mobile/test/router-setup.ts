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
  manifestUrl: null,
  sentryDsn: null,
}));
