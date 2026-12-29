// Is a screen reader (TalkBack, VoiceOver) running (A24.3): the system setting, followed while it changes.
import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

let running = false;
const listeners = new Set<() => void>();
let subscription: { remove: () => void } | null = null;

function set(value: boolean): void {
  if (value === running) return;
  running = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (subscription === null) {
    subscription = AccessibilityInfo.addEventListener('screenReaderChanged', set);
    void AccessibilityInfo.isScreenReaderEnabled().then(set);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscription?.remove();
      subscription = null;
    }
  };
}

export function useScreenReader(): boolean {
  return useSyncExternalStore(subscribe, () => running);
}

/** A message that appears on the screen is said too: Android does not announce a role `alert` by itself. */
export function useAnnounced(message: string | null): void {
  useEffect(() => {
    if (message !== null) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
