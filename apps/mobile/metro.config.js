// Metro config: Sentry (debug IDs for source maps) first, NativeWind v4 around it.
// expo/metro-config (which getSentryExpoConfig starts from) sets up the monorepo and the pnpm layout itself, so no
// watchFolders or nodeModulesPaths here.
//
// ME-3: a public build gets an empty module instead of the folders of the developer tools and of the design
// showcase. The check is made on the resolved file, so it catches the alias import, a relative import and a deep
// import alike.
const path = require('node:path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

const config = getSentryExpoConfig(__dirname);
// Embedded core database (src/db/core-asset.ts) and Drizzle migrations (babel.config.js turns them into text).
config.resolver.assetExts.push('db');
config.resolver.sourceExts.push('sql');

const stubbed = ['dev-tools', 'vitrin'].map((name) =>
  path.join(__dirname, 'src', 'features', name),
);

// APP_FLAVOR is set by eas.json (builds) and scripts/with-flavor.mjs (local exports); without it the flavor is dev.
if (process.env.APP_FLAVOR === 'public') {
  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const resolve = upstream ?? context.resolveRequest;
    const resolution = resolve(context, moduleName, platform);
    if (resolution.type !== 'sourceFile') return resolution;
    const folder = stubbed.find((directory) => {
      const relative = path.relative(directory, resolution.filePath);
      return !relative.startsWith('..') && !path.isAbsolute(relative);
    });
    return folder ? { type: 'sourceFile', filePath: path.join(folder, 'empty.ts') } : resolution;
  };
}

module.exports = withNativeWind(config, {
  input: path.join(__dirname, 'global.css'),
  configPath: path.join(__dirname, 'tailwind.config.js'),
  // nativewind-env.d.ts is committed; NativeWind must not rewrite tsconfig.json.
  disableTypeScriptGeneration: true,
});
