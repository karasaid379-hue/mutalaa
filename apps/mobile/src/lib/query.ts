// The one QueryClient of the app (A21.4; Mobil mimari 5). React Native has no window focus event, so
// focusManager follows AppState and onlineManager follows network.ts.
import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { bindOnlineManager } from './network';

AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
bindOnlineManager();

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 5 * 60_000 } },
});
