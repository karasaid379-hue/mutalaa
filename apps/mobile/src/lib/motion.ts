// Reduce Motion (A22.4): the system setting, followed while it changes, or the preference of the app.
// Reanimated's useReducedMotion keeps the value of the app start, so AccessibilityInfo is read here.
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { usePreview } from './preview';

let system = false;
const listeners = new Set<() => void>();
let subscription: { remove: () => void } | null = null;

function set(value: boolean): void {
  if (value === system) return;
  system = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (subscription === null) {
    subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', set);
    void AccessibilityInfo.isReduceMotionEnabled().then(set);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscription?.remove();
      subscription = null;
    }
  };
}

export function useReduceMotion(): boolean {
  const fromSystem = useSyncExternalStore(subscribe, () => system);
  const fromApp = usePreview((state) => state.reduceMotion);
  return fromSystem || fromApp;
}
