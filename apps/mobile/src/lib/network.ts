// The only source of the network state (Mobil mimari 11; K-56 item 9). expo-network asks the operating system and
// sends no request to a third party; NetInfo would, so its import is banned by ESLint.
import { onlineManager } from '@tanstack/react-query';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';

export type { NetworkState } from 'expo-network';
export { getNetworkStateAsync as readNetworkState, useNetworkState } from 'expo-network';

/** An unknown reachability counts as reachable: the request itself then shows whether it is. */
export function isOnline(state: NetworkState): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}

/** Binds the online state of TanStack Query to the network state of the device. */
export function bindOnlineManager(): void {
  onlineManager.setEventListener((setOnline) => {
    let heard = false;
    const subscription = addNetworkStateListener((state) => {
      heard = true;
      setOnline(isOnline(state));
    });
    getNetworkStateAsync().then(
      (state) => {
        // An event is newer than the first reading.
        if (!heard) setOnline(isOnline(state));
      },
      () => undefined, // Unreadable state: keep the default (online) and let requests fail on their own.
    );
    return () => subscription.remove();
  });
}
