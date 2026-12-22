// Tests for scripts/check-prebuild.mjs with a small fake android tree, and for the deletion guard of
// scripts/prebuild-snapshot.mjs (A21.7). No prebuild runs here.
// Run with: node --test test/node/check-prebuild.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPrebuild } from '../../scripts/check-prebuild.mjs';
import { a21Dir, repoRoot } from '../../scripts/lib/repo.mjs';
import {
  SNAPSHOT_DIR,
  assertSnapshotDir,
  removeSnapshot,
} from '../../scripts/prebuild-snapshot.mjs';
import { tempDir, writeTree } from './temp-dir.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const script = resolve(projectDir, 'scripts', 'check-prebuild.mjs');

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
// Synthetic bytes: the check compares names and checksums, it does not read the font.
const FONTS = { 'Deneme-Regular.ttf': 'synthetic font 1', 'Deneme-Bold.ttf': 'synthetic font 2' };

const uses = (name, extra = '') =>
  `<uses-permission android:name="android.permission.${name}"${extra}/>`;

const BASE = {
  permissions: [
    uses('FOREGROUND_SERVICE'),
    uses('FOREGROUND_SERVICE_MEDIA_PLAYBACK'),
    uses('MODIFY_AUDIO_SETTINGS'),
    uses('RECORD_AUDIO', ' tools:node="remove"'),
  ],
  service:
    '<service android:name="expo.modules.audio.service.AudioControlsService" android:exported="false" android:foregroundServiceType="mediaPlayback"/>',
  inputMode: 'adjustResize',
  debugPermissions: [uses('SYSTEM_ALERT_WINDOW')],
  properties: 'newArchEnabled=true\nandroid.minSdkVersion=24\n',
  appGradle:
    'android {\n  defaultConfig {\n    minSdkVersion rootProject.ext.minSdkVersion\n  }\n}\n',
};

const manifest = (body) =>
  `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n${body}\n</manifest>\n`;

/** A fake project folder with android/ and assets/fonts/SHA256SUMS; `change` overrides parts of BASE. */
function fakeProject(change = {}, files = {}) {
  const parts = { ...BASE, ...change };
  const root = tempDir('prebuild');
  writeTree(root, {
    'assets/fonts/SHA256SUMS': Object.entries(FONTS)
      .map(([name, content]) => `${sha256(content)} *${name}\n`)
      .join(''),
    ...Object.fromEntries(
      Object.entries(FONTS).map(([name, content]) => [
        `android/app/src/main/assets/fonts/${name}`,
        content,
      ]),
    ),
    'android/app/src/main/AndroidManifest.xml': manifest(
      `${parts.permissions.join('\n')}
<application>
${parts.service}
<activity android:name=".MainActivity" android:windowSoftInputMode="${parts.inputMode}"/>
</application>`,
    ),
    'android/app/src/debug/AndroidManifest.xml': manifest(parts.debugPermissions.join('\n')),
    'android/gradle.properties': parts.properties,
    'android/build.gradle': 'apply plugin: "expo-root-project"\n',
    'android/app/build.gradle': parts.appGradle,
    ...files,
  });
  return root;
}

async function problemsOf(change, files) {
  return (await checkPrebuild(fakeProject(change, files))).problems;
}

const assertProblem = (problems, pattern) =>
  assert.ok(
    problems.some((problem) => pattern.test(problem)),
    `no problem matching ${pattern}: ${JSON.stringify(problems)}`,
  );

test('a tree that matches the A21.5 table passes and reports what it saw', async () => {
  const { problems, facts } = await checkPrebuild(fakeProject());
  assert.deepEqual(problems, []);
  assert.equal(facts.minSdk, '24');
  assert.equal(facts.windowSoftInputMode, 'adjustResize');
  assert.deepEqual(facts.fonts, { found: 2, expected: 2 });
  assert.ok(facts.permissions.main.includes('android.permission.FOREGROUND_SERVICE'));
  assert.deepEqual(facts.permissions.debug, ['android.permission.SYSTEM_ALERT_WINDOW']);
});

test('RECORD_AUDIO may be absent or a removal, never a request', async () => {
  const without = BASE.permissions.filter((line) => !line.includes('RECORD_AUDIO'));
  assert.deepEqual(await problemsOf({ permissions: without }), []);

  const requested = await problemsOf({ permissions: [...without, uses('RECORD_AUDIO')] });
  assertProblem(requested, /main: android\.permission\.RECORD_AUDIO isteniyor/);

  const inDebug = await problemsOf({ debugPermissions: [uses('RECORD_AUDIO')] });
  assertProblem(inDebug, /debug: android\.permission\.RECORD_AUDIO isteniyor/);

  const variant = await problemsOf({
    debugPermissions: ['<uses-permission-sdk-23 android:name="android.permission.RECORD_AUDIO"/>'],
  });
  assertProblem(variant, /RECORD_AUDIO isteniyor/);
});

test('notification and microphone service permissions fail in any manifest; a comment does not count', async () => {
  for (const name of ['POST_NOTIFICATIONS', 'FOREGROUND_SERVICE_MICROPHONE']) {
    assertProblem(
      await problemsOf({ permissions: [...BASE.permissions, uses(name)] }),
      new RegExp(`main: android\\.permission\\.${name}`),
    );
    assertProblem(
      await problemsOf({ debugPermissions: [uses(name)] }),
      new RegExp(`debug: android\\.permission\\.${name}`),
    );
  }
  const commented = [...BASE.permissions, `<!-- ${uses('POST_NOTIFICATIONS')} -->`];
  assert.deepEqual(await problemsOf({ permissions: commented }), []);
});

test('the playback permissions and the audio service are required', async () => {
  const without = BASE.permissions.filter(
    (line) => !line.includes('FOREGROUND_SERVICE_MEDIA_PLAYBACK'),
  );
  assertProblem(
    await problemsOf({ permissions: without }),
    /FOREGROUND_SERVICE_MEDIA_PLAYBACK eksik/,
  );
  assertProblem(await problemsOf({ permissions: [] }), /FOREGROUND_SERVICE eksik/);
  assertProblem(await problemsOf({ service: '' }), /AudioControlsService servisi eksik/);
  assertProblem(
    await problemsOf({ service: BASE.service.replace('exported="false"', 'exported="true"') }),
    /disa kapali degil/,
  );
  assertProblem(
    await problemsOf({ service: BASE.service.replace('mediaPlayback', 'dataSync') }),
    /foregroundServiceType/,
  );
});

test('minSdk must be 24, in the property and in any literal of a Gradle file', async () => {
  assertProblem(await problemsOf({ properties: 'android.minSdkVersion=23\n' }), /bulunan: 23/);
  assertProblem(await problemsOf({ properties: 'newArchEnabled=true\n' }), /bulunan: yok/);
  assertProblem(
    await problemsOf({ appGradle: 'defaultConfig {\n    minSdkVersion 21\n}\n' }),
    /minSdk 21 yazili/,
  );
  assertProblem(
    await problemsOf({ appGradle: 'defaultConfig {\n}\n' }),
    /rootProject\.ext degerine bagli degil/,
  );
});

test('the keyboard layout mode must not be pan', async () => {
  assertProblem(await problemsOf({ inputMode: 'adjustPan' }), /adjustPan kullaniyor/);
  assertProblem(await problemsOf({ inputMode: 'adjustNothing' }), /adjustResize degil/);
});

test('every font of SHA256SUMS must be in the assets, byte for byte', async () => {
  const changed = await problemsOf(
    {},
    { 'android/app/src/main/assets/fonts/Deneme-Bold.ttf': 'other bytes' },
  );
  assertProblem(changed, /farkli \(SHA-256\): Deneme-Bold\.ttf/);

  const extraLine = `${sha256('x')} *Deneme-Italic.ttf\n${sha256(FONTS['Deneme-Bold.ttf'])} *Deneme-Bold.ttf\n`;
  const missing = await problemsOf({}, { 'assets/fonts/SHA256SUMS': extraLine });
  assertProblem(missing, /varligi yok: Deneme-Italic\.ttf/);
});

test('standalone run: exit 0 on a clean tree, 1 with findings, 2 without prebuild output', () => {
  const run = (dir) =>
    spawnSync(process.execPath, [script, dir], { encoding: 'utf8', shell: false });

  const clean = run(fakeProject());
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /Prebuild denetimi temiz/);

  const dirty = run(fakeProject({ inputMode: 'adjustPan' }));
  assert.equal(dirty.status, 1);
  assert.match(dirty.stdout, /adjustPan/);

  assert.equal(run(tempDir('prebuild-empty')).status, 2);
});

test('only .tmp/a21/prebuild-src may be deleted', () => {
  assert.equal(SNAPSHOT_DIR, resolve(repoRoot, '.tmp', 'a21', 'prebuild-src'));
  assertSnapshotDir(SNAPSHOT_DIR);
  for (const target of [
    a21Dir,
    repoRoot,
    projectDir,
    resolve(SNAPSHOT_DIR, 'apps'),
    resolve(SNAPSHOT_DIR, '..', 'prebuild-src-2'),
    resolve(SNAPSHOT_DIR, '..', '..'),
  ]) {
    assert.throws(() => removeSnapshot(target), /Silme reddedildi/, target);
  }
});
