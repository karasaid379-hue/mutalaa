// The one QueryClient of the app (A21.4; Mobil mimari 5). React Native has no window focus event, so
// focusManager follows AppState. onlineManager is bound in A23, once the network module is chosen.
import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 5 * 60_000 } },
});
