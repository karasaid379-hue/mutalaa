// Import this before @sentry/react-native. The SDK starts cleanup intervals, one of them while it is imported,
// that stop by themselves after five seconds, later than the tests end. Only intervals are faked; promises,
// timeouts and dates stay real.
import { jest } from '@jest/globals';

jest.useFakeTimers({
  doNotFake: [
    'Date',
    'hrtime',
    'nextTick',
    'performance',
    'queueMicrotask',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'requestIdleCallback',
    'cancelIdleCallback',
    'setImmediate',
    'clearImmediate',
    'setTimeout',
    'clearTimeout',
  ],
});
