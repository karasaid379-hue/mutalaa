// The mock of Reanimated that the testing library of the router puts in place makes a new shared value on every
// render; the real hook keeps one. A gesture that keeps state in shared values needs that. `jest.restoreAllMocks`
// takes it away again.
import { jest } from '@jest/globals';
import { useRef } from 'react';

export function keepSharedValues(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const reanimated = require('react-native-reanimated') as typeof import('react-native-reanimated');
  const make = reanimated.useSharedValue;
  jest.spyOn(reanimated, 'useSharedValue').mockImplementation(<Value>(init: Value) => {
    const kept = useRef<ReturnType<typeof make<Value>>>(undefined);
    kept.current ??= make(init);
    return kept.current as never;
  });
}
