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
  ayahs: (first: number, last: number, coreVersion: string) =>
    ['kuran', 'ayetler', first, last, coreVersion] as const,
  lineLayout: (coreVersion: string) => ['kuran', 'satir-duzeni', coreVersion] as const,
  pageLines: (page: number, coreVersion: string) =>
    ['kuran', 'satirlar', page, coreVersion] as const,
  mealIds: (coreVersion: string) => ['kuran', 'mealler', coreVersion] as const,
  meals: (meal: string, first: number, last: number, coreVersion: string) =>
    ['kuran', 'meal', meal, first, last, coreVersion] as const,
  credit: (sourceId: string, coreVersion: string) => ['atif', sourceId, coreVersion] as const,
  card: (anchor: string, words: string, coreVersion: string) =>
    ['baglanti', 'kart', anchor, words, coreVersion] as const,
  links: (query: string, words: string, meal: string, coreVersion: string) =>
    ['baglanti', 'sorgu', query, words, meal, coreVersion] as const,
  rowTexts: (keys: string, selected: string, coreVersion: string) =>
    ['baglanti', 'metin', keys, selected, coreVersion] as const,
};

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 5 * 60_000 } },
});
