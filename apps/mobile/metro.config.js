// Metro config: Sentry (debug IDs for source maps) first, NativeWind v4 around it.
// expo/metro-config (which getSentryExpoConfig starts from) sets up the monorepo and the pnpm layout itself, so no
// watchFolders or nodeModulesPaths here. The dev-tools resolver (ME-3) is added in A21.3.
const path = require('node:path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

const config = getSentryExpoConfig(__dirname);

module.exports = withNativeWind(config, {
  input: path.join(__dirname, 'global.css'),
  configPath: path.join(__dirname, 'tailwind.config.js'),
  // nativewind-env.d.ts is committed; NativeWind must not rewrite tsconfig.json.
  disableTypeScriptGeneration: true,
});
