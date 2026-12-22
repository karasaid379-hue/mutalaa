// Metro config: Sentry (debug IDs for source maps) first, NativeWind v4 around it.
// expo/metro-config (which getSentryExpoConfig starts from) sets up the monorepo and the pnpm layout itself, so no
// watchFolders or nodeModulesPaths here.
//
// ME-3: a public build gets an empty module instead of src/features/dev-tools. The check is made on the resolved
// file, so it catches the alias import, a relative import and a deep import alike.
const path = require('node:path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

const config = getSentryExpoConfig(__dirname);

const devToolsDir = path.join(__dirname, 'src', 'features', 'dev-tools');
const devToolsStub = path.join(devToolsDir, 'empty.ts');

// APP_FLAVOR is set by eas.json (builds) and scripts/with-flavor.mjs (local exports); without it the flavor is dev.
if (process.env.APP_FLAVOR === 'public') {
  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const resolve = upstream ?? context.resolveRequest;
    const resolution = resolve(context, moduleName, platform);
    if (resolution.type !== 'sourceFile') return resolution;
    const relative = path.relative(devToolsDir, resolution.filePath);
    const inside = !relative.startsWith('..') && !path.isAbsolute(relative);
    return inside ? { type: 'sourceFile', filePath: devToolsStub } : resolution;
  };
}

module.exports = withNativeWind(config, {
  input: path.join(__dirname, 'global.css'),
  configPath: path.join(__dirname, 'tailwind.config.js'),
  // nativewind-env.d.ts is committed; NativeWind must not rewrite tsconfig.json.
  disableTypeScriptGeneration: true,
});
