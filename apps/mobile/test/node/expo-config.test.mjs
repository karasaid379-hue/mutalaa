// Tests for app.config.ts (A21.5): the resolved Expo config of the three build types, the plugin options, the
// permissions and the values passed to the app through `extra`. Each case runs the real `expo config` command
// with APP_FLAVOR set in the environment of the child process (scripts/lib/spawn-bin.mjs).
// Run with: node --test test/node/expo-config.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FLAVORS, resolveExpoEntry, runBin } from '../../scripts/lib/spawn-bin.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Child environment: nothing from the machine decides the result. EXPO_NO_DOTENV keeps the Expo CLI from loading
// a developer's .env.local; MANIFEST_URL and SENTRY_DSN are cleared and set per case.
function cleanEnv(extra = {}) {
  const env = { ...process.env, EXPO_NO_DOTENV: '1' };
  for (const name of ['APP_FLAVOR', 'MANIFEST_URL', 'SENTRY_DSN']) delete env[name];
  return { ...env, ...extra };
}

const cache = new Map();

/** Resolved config of one build type, run once per combination. `type` is `public` or `introspect`. */
function expoConfig(flavor, type, env = {}) {
  const key = JSON.stringify([flavor, type, env]);
  if (!cache.has(key)) {
    cache.set(
      key,
      runBin('expo', ['config', '--json', '--type', type], {
        flavor,
        projectDir,
        baseEnv: cleanEnv(env),
        spawnOptions: { stdio: 'pipe' },
      }).then(({ code, stdout, stderr }) => {
        assert.equal(code, 0, `expo config (${flavor}, ${type}) failed:\n${stderr}`);
        return JSON.parse(stdout);
      }),
    );
  }
  return cache.get(key);
}

const EXPECTED = {
  dev: { name: 'Mütâlaa dev', id: 'app.mutalaa.dev', scheme: 'mutalaa-dev' },
  internal: { name: 'Mütâlaa internal', id: 'app.mutalaa.internal', scheme: 'mutalaa-internal' },
  public: { name: 'Mütâlaa', id: 'app.mutalaa', scheme: 'mutalaa' },
};

const EXPECTED_PLUGINS = [
  'expo-router',
  'expo-audio',
  'expo-sqlite',
  'expo-font',
  'expo-splash-screen',
  'expo-build-properties',
  '@sentry/react-native/expo',
];

const pluginName = (plugin) => (Array.isArray(plugin) ? plugin[0] : plugin);
const pluginOptions = (config, name) => {
  const plugin = config.plugins.find((entry) => pluginName(entry) === name);
  assert.ok(plugin, `plugin missing: ${name}`);
  return Array.isArray(plugin) ? plugin[1] : undefined;
};

// Expo serializes a null in app.config.ts as {} (@expo/config Serialize.serializeAndEvaluate), so a missing
// value arrives as null or as {}; env.ts treats both as missing.
const isMissing = (value) =>
  value === null || (typeof value === 'object' && Object.keys(value).length === 0);

test('app.json is gone: app.config.ts is the only config', () => {
  assert.ok(existsSync(resolve(projectDir, 'app.config.ts')));
  assert.ok(!existsSync(resolve(projectDir, 'app.json')));
});

for (const flavor of FLAVORS) {
  test(`${flavor}: name, application ID, scheme and flavor`, async () => {
    const config = await expoConfig(flavor, 'public');
    const expected = EXPECTED[flavor];
    assert.equal(config.name, expected.name);
    assert.equal(config.slug, 'mutalaa');
    assert.equal(config.scheme, expected.scheme);
    assert.equal(config.android.package, expected.id);
    assert.equal(config.ios.bundleIdentifier, expected.id);
    assert.equal(config.extra.flavor, flavor);
    assert.deepEqual(config.runtimeVersion, { policy: 'fingerprint' });
  });

  test(`${flavor}: plugin list and options`, async () => {
    const config = await expoConfig(flavor, 'public');
    assert.deepEqual(config.plugins.map(pluginName), EXPECTED_PLUGINS);

    // minSdk 24 (K-54 item 3).
    assert.deepEqual(pluginOptions(config, 'expo-router'), { sitemap: false });
    assert.equal(pluginOptions(config, 'expo-build-properties').android.minSdkVersion, 24);
    assert.deepEqual(pluginOptions(config, 'expo-sqlite'), { enableFTS: true });
    // All four options are written out: without them expo-audio adds RECORD_AUDIO on Android.
    assert.deepEqual(pluginOptions(config, 'expo-audio'), {
      microphonePermission: false,
      recordAudioAndroid: false,
      enableBackgroundRecording: false,
      enableBackgroundPlayback: true,
    });
    // organization, project and url come from SENTRY_ORG, SENTRY_PROJECT and SENTRY_URL in the EAS environment.
    const sentry = pluginOptions(config, '@sentry/react-native/expo') ?? {};
    for (const key of ['organization', 'project', 'url', 'authToken']) {
      assert.ok(!(key in sentry), `Sentry plugin must not carry ${key}`);
    }
    assert.ok(pluginOptions(config, 'expo-font').fonts.length > 0);
  });

  test(`${flavor}: the keyboard layout mode is not pan, RECORD_AUDIO is blocked`, async () => {
    const { android } = await expoConfig(flavor, 'public');
    // The default (resize) is what TrueSheet needs: the key is not written, and if it ever is, it is `resize`.
    assert.ok([undefined, 'resize'].includes(android.softwareKeyboardLayoutMode));
    assert.ok(android.blockedPermissions.includes('android.permission.RECORD_AUDIO'));
    // The plugin options alone keep the permission out (recordAudioAndroid: false); blocking is the second line.
    assert.ok(!android.permissions.includes('android.permission.RECORD_AUDIO'));
  });

  test(`${flavor}: the resolved Android permissions have no RECORD_AUDIO (introspect)`, async () => {
    const { android, ios } = await expoConfig(flavor, 'introspect');
    const permissions = android.permissions;
    assert.ok(Array.isArray(permissions) && permissions.length > 0);
    assert.ok(!permissions.includes('android.permission.RECORD_AUDIO'));
    // Background playback only (A21.5 table): no recording, no notification permission.
    assert.ok(!permissions.includes('android.permission.POST_NOTIFICATIONS'));
    assert.ok(!permissions.includes('android.permission.FOREGROUND_SERVICE_MICROPHONE'));
    for (const wanted of [
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ]) {
      assert.ok(permissions.includes(wanted), `missing permission: ${wanted}`);
    }
    // iOS: audio background mode, no microphone usage text.
    assert.ok(ios.infoPlist.UIBackgroundModes.includes('audio'));
    assert.ok(!('NSMicrophoneUsageDescription' in ios.infoPlist));
  });
}

test('MANIFEST_URL and SENTRY_DSN in the environment reach extra', async () => {
  const config = await expoConfig('internal', 'public', {
    MANIFEST_URL: 'http://192.168.1.50:8333/mutalaa/dev/manifest.json',
    SENTRY_DSN: 'https://public@example.invalid/1',
  });
  assert.equal(config.extra.manifestUrl, 'http://192.168.1.50:8333/mutalaa/dev/manifest.json');
  assert.equal(config.extra.sentryDsn, 'https://public@example.invalid/1');
  assert.equal(config.extra.flavor, 'internal');
});

test('without MANIFEST_URL and SENTRY_DSN the values in extra are missing (null)', async () => {
  const config = await expoConfig('public', 'public');
  assert.ok(isMissing(config.extra.manifestUrl), JSON.stringify(config.extra.manifestUrl));
  assert.ok(isMissing(config.extra.sentryDsn), JSON.stringify(config.extra.sentryDsn));
});

test('the EAS project ID is optional: without it the config is valid and has no updates.url', async () => {
  // eas init (İ-15) has not run yet, so the ID is not in app.config.ts. A21.7 writes it by hand; then updates.url and
  // extra.eas.projectId must appear together and agree. Both states are valid; a half-written one is not.
  const config = await expoConfig('dev', 'public');
  const projectId = config.extra.eas?.projectId;
  const updatesUrl = config.updates?.url;
  if (projectId === undefined) {
    assert.equal(config.extra.eas, undefined);
    assert.equal(updatesUrl, undefined);
  } else {
    assert.match(projectId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    assert.equal(updatesUrl, `https://u.expo.dev/${projectId}`);
  }
});

test('an invalid APP_FLAVOR stops the config with a clear error; without APP_FLAVOR the build type is dev', () => {
  const run = (env) =>
    spawnSync(
      process.execPath,
      [resolveExpoEntry(projectDir), 'config', '--json', '--type', 'public'],
      {
        cwd: projectDir,
        env,
        encoding: 'utf8',
        shell: false,
        windowsHide: true,
      },
    );

  const invalid = run(cleanEnv({ APP_FLAVOR: 'staging', CI: '1' }));
  assert.notEqual(invalid.status, 0);
  assert.match(`${invalid.stdout}${invalid.stderr}`, /APP_FLAVOR gecersiz.*staging/);

  const empty = run(cleanEnv({ APP_FLAVOR: '', CI: '1' }));
  // On Windows an empty variable does not exist; on other systems it is invalid. Either way it must not be a
  // silent fallback to another build type than dev.
  if (empty.status === 0) assert.equal(JSON.parse(empty.stdout).extra.flavor, 'dev');
  else assert.match(`${empty.stdout}${empty.stderr}`, /APP_FLAVOR gecersiz/);

  const unset = run(cleanEnv({ CI: '1' }));
  assert.equal(unset.status, 0, unset.stderr);
  const config = JSON.parse(unset.stdout);
  assert.equal(config.extra.flavor, 'dev');
  assert.equal(config.scheme, 'mutalaa-dev');
  assert.equal(config.android.package, 'app.mutalaa.dev');
});

test('.env.example lists the three variables with placeholder values only', () => {
  const lines = readFileSync(resolve(projectDir, '.env.example'), 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'));
  const values = Object.fromEntries(lines.map((line) => line.split(/=(.*)/s).slice(0, 2)));
  assert.deepEqual(Object.keys(values), ['APP_FLAVOR', 'MANIFEST_URL', 'SENTRY_DSN']);
  assert.equal(values.APP_FLAVOR, 'dev');
  // A LAN address of the documentation (Yerel geliştirme 5), not a real one; the DSN stays empty.
  assert.equal(values.MANIFEST_URL, 'http://192.168.1.50:8333/mutalaa/dev/manifest.json');
  assert.equal(values.SENTRY_DSN, '');
});
