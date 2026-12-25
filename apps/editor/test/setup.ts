import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The first test of a file that opens a screen waits for its lazy route, which Vitest compiles then. With every worker
// busy that takes longer than the default of one second.
configure({ asyncUtilTimeout: 4_000 });

afterEach(() => {
  cleanup();
});
