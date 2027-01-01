// The mock of Reanimated that the testing library of the router puts in place makes a new shared value on every
// render; the real hook keeps one. A gesture that keeps state in shared values needs that. `jest.restoreAllMocks`
// takes it away again.
import { jest } from '@jest/globals';
import { useRef } from 'react';

/** The mock itself: a spy needs the object that the app reads from. */
export const reanimated = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react-native-reanimated') as typeof import('react-native-reanimated');

export function keepSharedValues(): void {
  const make = reanimated().useSharedValue;
  jest.spyOn(reanimated(), 'useSharedValue').mockImplementation(<Value>(init: Value) => {
    const kept = useRef<ReturnType<typeof make<Value>>>(undefined);
    if (kept.current === undefined) {
      const value = make(init);
      // The mock has no `modify`; nothing listens to its values, so telling them again does nothing.
      kept.current = new Proxy(value, {
        get: (target, key) => (key === 'modify' ? () => {} : (Reflect.get(target, key) as unknown)),
      });
    }
    return kept.current as never;
  });
}

/** The mock works an animated style out when the component is drawn; this one does it whenever the style is read. */
export function liveAnimatedStyles(): void {
  jest.spyOn(reanimated(), 'useAnimatedStyle').mockImplementation(((updater: () => object) => {
    const style = {};
    for (const key of Object.keys(updater())) {
      Object.defineProperty(style, key, {
        enumerable: true,
        get: () => (updater() as Record<string, unknown>)[key],
      });
    }
    return style;
  }) as never);
}
