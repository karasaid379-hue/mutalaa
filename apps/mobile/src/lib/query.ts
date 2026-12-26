// The one QueryClient of the app (A21.4; Mobil mimari 5). React Native has no window focus event, so
// focusManager follows AppState and onlineManager follows network.ts.
import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { bindOnlineManager } from './network';

AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
bindOnlineManager();

/** Content queries do not wait for the network and stay fresh until the version of the pack changes. */
export const contentQuery = {
  networkMode: 'always',
  staleTime: Infinity,
  gcTime: 10 * 60_000,
} as const;

/** Query keys. A content key ends with the pack version. */
export const qk = {
  manifest: (flavor: string) => ['manifest', flavor] as const,
  pageMap: (coreVersion: string) => ['kuran', 'sayfa-haritasi', coreVersion] as const,
  surahs: (coreVersion: string) => ['kuran', 'sureler', coreVersion] as const,
  juz: (coreVersion: string) => ['kuran', 'cuzler', coreVersion] as const,
  page: (page: number, coreVersion: string) => ['kuran', 'sayfa', page, coreVersion] as const,
};

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 5 * 60_000 } },
});
