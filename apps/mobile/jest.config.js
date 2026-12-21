// Minimal Jest config (A21.2). The Jest tests, the pnpm transformIgnorePatterns and the setup file come in A21.6.
// test/node/*.test.mjs belong to the Node test runner (`node --test`, run by `verify`), not to Jest.
module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/test/node/', '<rootDir>/dist/'],
};
