// Tests for eas.json (A21.5): CLI settings, pinned tool versions, and the profile, environment, channel and
// APP_FLAVOR mapping. Run with: node --test test/node/eas-json.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const repoRoot = resolve(projectDir, '..', '..');

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const eas = readJson(resolve(projectDir, 'eas.json'));
const rootPackage = readJson(resolve(repoRoot, 'package.json'));
const nodeVersion = readFileSync(resolve(repoRoot, '.nvmrc'), 'utf8').trim();

// A21.5 table: profile, EAS environment, channel (none for the development client) and the APP_FLAVOR value.
const PROFILES = {
  development: { environment: 'development', channel: undefined, flavor: 'dev' },
  internal: { environment: 'preview', channel: 'internal', flavor: 'internal' },
  production: { environment: 'production', channel: 'production', flavor: 'public' },
};

// Names that live in EAS environment variables (`eas env:set`); the same name is never defined twice.
const EAS_ENVIRONMENT_NAMES = [
  'MANIFEST_URL',
  'SENTRY_DSN',
  'SENTRY_ORG',
  'SENTRY_PROJECT',
  'SENTRY_URL',
  'SENTRY_AUTH_TOKEN',
];

test('cli: version 28.5.0, remote app version, a commit is required', () => {
  assert.deepEqual(eas.cli, { version: '28.5.0', appVersionSource: 'remote', requireCommit: true });
});

test('the eas-cli version equals the one pinned in eas-build.yml', () => {
  const workflow = readFileSync(resolve(repoRoot, '.github', 'workflows', 'eas-build.yml'), 'utf8');
  const match = /^\s*eas-version:\s*([0-9]+\.[0-9]+\.[0-9]+)\s*$/m.exec(workflow);
  assert.ok(match, 'eas-version not found in eas-build.yml');
  assert.equal(match[1], eas.cli.version);
});

test('there are exactly the development, internal and production build profiles', () => {
  assert.deepEqual(Object.keys(eas.build).sort(), Object.keys(PROFILES).sort());
});

test('every profile pins pnpm to devEngines.packageManager and node to .nvmrc, and uses the sdk-58 image', () => {
  const { name, version } = rootPackage.devEngines.packageManager;
  assert.equal(name, 'pnpm');
  assert.match(version, /^[0-9]+\.[0-9]+\.[0-9]+$/, 'eas-json accepts only a full semver for pnpm');
  assert.match(nodeVersion, /^[0-9]+\.[0-9]+\.[0-9]+$/);
  for (const [profile, config] of Object.entries(eas.build)) {
    assert.equal(config.pnpm, version, `${profile}: pnpm`);
    assert.equal(config.node, nodeVersion, `${profile}: node`);
    // `image` is not a top-level profile key: eas-cli 28.5.0 rejects it ("build.<profile>.image is not allowed").
    // It belongs to the platform part, and only Android is built in v1.
    assert.ok(!('image' in config), `${profile}: image must be under android`);
    assert.deepEqual(config.android, { image: 'sdk-58' }, `${profile}: android.image`);
  }
});

test('every profile uses only keys that eas-cli 28.5.0 accepts at the top level of a build profile', () => {
  // CommonBuildProfileSchema plus extends, android and ios (packages/eas-json/src/build/schema.ts @ v28.5.0);
  // eas-cli validates with allowUnknown: false, so any other key stops `eas build`.
  const accepted = new Set([
    'resourceClass',
    'permissions',
    'env',
    'node',
    'corepack',
    'pnpm',
    'bun',
    'yarn',
    'expoCli',
    'credentialsSource',
    'distribution',
    'releaseChannel',
    'channel',
    'developmentClient',
    'prebuildCommand',
    'autoIncrement',
    'buildArtifactPaths',
    'uploadSourceMaps',
    'cache',
    'config',
    'withoutCredentials',
    'environment',
    'extends',
    'android',
    'ios',
  ]);
  for (const [profile, config] of Object.entries(eas.build)) {
    for (const key of Object.keys(config)) {
      assert.ok(accepted.has(key), `${profile}: "${key}" is not accepted by eas-cli`);
    }
  }
});

test('corepack is not used in any profile (K-32)', () => {
  for (const [profile, config] of Object.entries(eas.build)) {
    assert.ok(!('corepack' in config), `${profile} sets corepack`);
  }
});

test('profile, EAS environment and APP_FLAVOR mapping', () => {
  for (const [profile, expected] of Object.entries(PROFILES)) {
    const config = eas.build[profile];
    assert.equal(config.environment, expected.environment, `${profile}: environment`);
    assert.equal(config.env.APP_FLAVOR, expected.flavor, `${profile}: APP_FLAVOR`);
  }
});

test('channels: development has none, internal and production have their own', () => {
  assert.ok(
    !('channel' in eas.build.development),
    'a channel has no effect on a development client',
  );
  assert.equal(eas.build.internal.channel, 'internal');
  assert.equal(eas.build.production.channel, 'production');
});

test('distribution, development client and build number', () => {
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.build.development.distribution, 'internal');
  assert.equal(eas.build.internal.distribution, 'internal');
  assert.ok(!('developmentClient' in eas.build.internal));
  assert.ok(!('developmentClient' in eas.build.production));
  assert.equal(eas.build.production.autoIncrement, true);
  assert.ok(!('autoIncrement' in eas.build.development));
  assert.ok(!('autoIncrement' in eas.build.internal));
});

test('SENTRY_DISABLE_AUTO_UPLOAD=true is set in the development profile only', () => {
  assert.equal(eas.build.development.env.SENTRY_DISABLE_AUTO_UPLOAD, 'true');
  assert.ok(!('SENTRY_DISABLE_AUTO_UPLOAD' in eas.build.internal.env));
  assert.ok(!('SENTRY_DISABLE_AUTO_UPLOAD' in eas.build.production.env));
});

test('the env field holds only build-type values: no name of an EAS environment variable', () => {
  const allowed = {
    development: ['APP_FLAVOR', 'SENTRY_DISABLE_AUTO_UPLOAD'],
    internal: ['APP_FLAVOR'],
    production: ['APP_FLAVOR'],
  };
  for (const [profile, config] of Object.entries(eas.build)) {
    for (const name of EAS_ENVIRONMENT_NAMES) {
      assert.ok(
        !(name in config.env),
        `${profile}: ${name} belongs to the EAS environment, not to eas.json`,
      );
    }
    assert.deepEqual(
      Object.keys(config.env).sort(),
      allowed[profile].sort(),
      `${profile}: env keys`,
    );
    for (const [name, value] of Object.entries(config.env)) {
      assert.equal(typeof value, 'string', `${profile}: ${name} must be a string`);
    }
  }
});

test('no .easignore: with requireCommit the archive comes from HEAD and .easignore would disable .gitignore files', () => {
  assert.ok(!existsSync(resolve(projectDir, '.easignore')));
  assert.ok(!existsSync(resolve(repoRoot, '.easignore')));
});
