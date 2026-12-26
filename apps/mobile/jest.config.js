// Jest config (A21). test/node/*.test.mjs belong to the Node test runner (`node --test`, run by `verify`), not
// to Jest.
const expoPreset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  resolver: '<rootDir>/test/jest-resolver.js',
  moduleNameMapper: {
    '\\.css$': '<rootDir>/test/style-mock.js',
    // The sheet library is native; a test of its own may still mock it with jest.mock.
    '^@lodev09/react-native-true-sheet$': '<rootDir>/test/support/true-sheet.tsx',
    // The embedded core is not in git, so a fresh clone (CI) has none.
    '/assets/db/core\\.json$': '<rootDir>/test/support/core.json',
    '/assets/db/core\\.db$': '<rootDir>/test/support/core-db.js',
    // Jest does not transform the ES modules of lucide; its CommonJS build holds the same icons.
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
  },
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/test/node/', '<rootDir>/dist/'],
  // The first router render of a file transforms the whole route tree inside the test. With a cold cache (a
  // fresh clone, CI) that takes far longer than the 5 s default.
  testTimeout: 60_000,
  // The preset transforms only @sentry/react-native. Its ESM dependencies (@sentry/core, @sentry/browser,
  // @sentry/react, @sentry-internal/*) need the transform too, @rn-primitives and nativewind ship JSX, and @noble,
  // canonicalize, uuid and snowball-stemmers-js are ES modules only.
  transformIgnorePatterns: expoPreset.transformIgnorePatterns.map((pattern) =>
    pattern.replace(
      '@sentry/react-native',
      '@sentry|@rn-primitives|nativewind|@noble|canonicalize|uuid|snowball-stemmers-js',
    ),
  ),
};
