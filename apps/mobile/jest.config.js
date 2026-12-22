// Jest config (A21). test/node/*.test.mjs belong to the Node test runner (`node --test`, run by `verify`), not
// to Jest.
const expoPreset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  resolver: '<rootDir>/test/jest-resolver.js',
  moduleNameMapper: { '\\.css$': '<rootDir>/test/style-mock.js' },
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/test/node/', '<rootDir>/dist/'],
  // The preset transforms only @sentry/react-native. Its ESM dependencies (@sentry/core, @sentry/browser,
  // @sentry/react, @sentry-internal/*) need the transform too, and @rn-primitives ships JSX.
  transformIgnorePatterns: expoPreset.transformIgnorePatterns.map((pattern) =>
    pattern.replace('@sentry/react-native', '@sentry|@rn-primitives'),
  ),
};
