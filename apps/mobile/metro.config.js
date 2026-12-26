// Metro config: Sentry (debug IDs for source maps) first, NativeWind v4 around it.
// expo/metro-config (which getSentryExpoConfig starts from) sets up the monorepo and the pnpm layout itself, so no
// watchFolders or nodeModulesPaths here.
//
// ME-3: a public build gets an empty module instead of the folders of the developer tools and of the design
// showcase. The check is made on the resolved file, so it catches the alias import, a relative import and a deep
// import alike.
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');
const { coreFlavor } = require('./scripts/lib/core-flavor.cjs');
const { KFGQPC_FONT, KFGQPC_MODULE, kfgqpcEnabled } = require('./scripts/lib/kfgqpc.cjs');

const config = getSentryExpoConfig(__dirname);
// Embedded core database (src/db/core-asset.ts); Drizzle migrations and licence texts (babel.config.js turns them into
// text).
config.resolver.assetExts.push('db');
config.resolver.sourceExts.push('sql', 'txt');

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

// KFGQPC Hafs (K-57 item 10): src/features/dev-tools/kfgqpc-font.ts exports null, and only a developer's own dev server
// that asks for it gets the font in its place. The call throws where the font must never be.
if (kfgqpcEnabled(process.env, console.warn)) {
  if (!existsSync(KFGQPC_FONT)) throw new Error(`KFGQPC yazi tipi yok: ${KFGQPC_FONT}`);
  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const resolution = (upstream ?? context.resolveRequest)(context, moduleName, platform);
    // path.relative, not ===: on Windows the case of the drive letter may differ.
    return resolution.type === 'sourceFile' &&
      path.relative(KFGQPC_MODULE, resolution.filePath) === ''
      ? { type: 'assetFiles', filePaths: [KFGQPC_FONT] }
      : resolution;
  };
}

// Embedded core (K-56 item 7). `verify` bundles the synthetic core of test/fixtures/core, so it needs no local store and
// leaves assets/db alone. Every other bundle takes assets/db, and only a dev bundle may find the placeholder there.
const fixtureCore = process.env.MUTALAA_FIXTURE_CORE === '1';
if (fixtureCore) {
  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const file = /\/assets\/db\/(core\.(?:db|json))$/.exec(moduleName)?.[1];
    const target = file ? path.join(__dirname, 'test', 'fixtures', 'core', file) : moduleName;
    return (upstream ?? context.resolveRequest)(context, target, platform);
  };
} else {
  const info = path.join(__dirname, 'assets', 'db', 'core.json');
  const flavor = process.env.APP_FLAVOR ?? 'dev';
  if (!existsSync(info)) {
    console.warn('assets/db/core.json yok: once scripts/fetch-core.mjs calistirin.');
  } else if (flavor !== 'dev' && JSON.parse(readFileSync(info, 'utf8')).fixture !== false) {
    throw new Error('Sentetik yer tutucu core yalniz dev derlemesinde kullanilir (K-56 madde 7).');
  } else {
    // The app would refuse the pack at every start.
    const found = coreFlavor(path.join(path.dirname(info), 'core.db'));
    if (found !== null && found !== flavor) {
      throw new Error(`assets/db/core.db ${found} derlemesinin paketi, bu derleme ${flavor}.`);
    }
  }
}

module.exports = withNativeWind(config, {
  input: path.join(__dirname, 'global.css'),
  configPath: path.join(__dirname, 'tailwind.config.js'),
  // nativewind-env.d.ts is committed; NativeWind must not rewrite tsconfig.json.
  disableTypeScriptGeneration: true,
});
