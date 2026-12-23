// Tests for src/lib/network.ts (A23.3): the six network states and the binding of onlineManager.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { onlineManager } from '@tanstack/react-query';
import { NetworkStateType, type NetworkState } from 'expo-network';

import { bindOnlineManager, isOnline } from '../src/lib/network';

type Listener = (state: NetworkState) => void;
const mockListeners = new Set<Listener>();
let mockFirst: Promise<NetworkState>;
jest.mock('expo-network', () => ({
  NetworkStateType: { NONE: 'NONE', UNKNOWN: 'UNKNOWN', CELLULAR: 'CELLULAR', WIFI: 'WIFI' },
  addNetworkStateListener: (listener: Listener) => {
    mockListeners.add(listener);
    return { remove: () => mockListeners.delete(listener) };
  },
  getNetworkStateAsync: () => mockFirst,
}));

const { NONE, CELLULAR, WIFI } = NetworkStateType;
const wifi: NetworkState = { type: WIFI, isConnected: true, isInternetReachable: true };
const airplane: NetworkState = { type: NONE, isConnected: false, isInternetReachable: false };

const STATES: [string, NetworkState, boolean][] = [
  ['Wi-Fi with internet', wifi, true],
  ['Wi-Fi without internet', { ...wifi, isInternetReachable: false }, false],
  ['mobile data', { type: CELLULAR, isConnected: true, isInternetReachable: true }, true],
  ['airplane mode', airplane, false],
  ['connected, reachability unknown', { type: WIFI, isConnected: true }, true],
  ['nothing known', {}, false],
];

const emit = (state: NetworkState) => mockListeners.forEach((listener) => listener(state));
const settle = () => new Promise((done) => setImmediate(done));

let unsubscribe = () => {};
afterEach(() => unsubscribe());

describe('isOnline', () => {
  it.each(STATES)('%s', (_name, state, expected) => {
    expect(isOnline(state)).toBe(expected);
  });
});

describe('bindOnlineManager', () => {
  async function bind(first: Promise<NetworkState>) {
    mockFirst = first;
    onlineManager.setOnline(true);
    bindOnlineManager();
    const seen: unknown[] = [];
    unsubscribe = onlineManager.subscribe((online) => seen.push(online));
    return seen;
  }

  it('passes a strict boolean for every state and follows the return of the network', async () => {
    const seen = await bind(Promise.resolve(airplane));
    await settle();
    expect(onlineManager.isOnline()).toBe(false);
    for (const [, state, expected] of STATES) {
      emit(state);
      expect(onlineManager.isOnline()).toBe(expected);
    }
    emit(wifi);
    expect(onlineManager.isOnline()).toBe(true);
    expect(seen.every((value) => typeof value === 'boolean')).toBe(true);
  });

  it('does not let the first reading replace a newer event', async () => {
    let answer!: (state: NetworkState) => void;
    await bind(new Promise((resolve) => (answer = resolve)));
    emit(airplane);
    answer(wifi);
    await settle();
    expect(onlineManager.isOnline()).toBe(false);
  });

  it('stays online when the state cannot be read', async () => {
    await bind(Promise.reject(new Error('deneme')));
    await settle();
    expect(onlineManager.isOnline()).toBe(true);
  });
});
