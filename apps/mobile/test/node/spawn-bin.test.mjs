// Tests for scripts/lib/spawn-bin.mjs and scripts/with-flavor.mjs (A21.2).
// Run with: node --test test/node/spawn-bin.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  FLAVORS,
  SpawnBinError,
  buildChildEnv,
  createSpawnSpec,
  resolveExpoEntry,
  resolvePnpmEntry,
  runBin,
} from '../../scripts/lib/spawn-bin.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const withFlavor = resolve(projectDir, 'scripts', 'with-flavor.mjs');
const isShellScript = (file) => /\.(cmd|bat|ps1)$/i.test(file);

test('the Expo entry comes from bin.expo and is a JS file, not a .cmd or .bat file', () => {
  const entry = resolveExpoEntry(projectDir);
  assert.ok(existsSync(entry), `entry does not exist: ${entry}`);
  assert.ok(!isShellScript(entry), `entry is a shell script: ${entry}`);
  assert.match(entry, /expo[\\/]bin[\\/]cli$/);
});

test('an Expo spec runs the entry with the current Node binary, without a shell', () => {
  const spec = createSpawnSpec('expo', ['export', '--platform', 'android'], {
    flavor: 'dev',
    projectDir,
  });
  assert.equal(spec.command, process.execPath);
  assert.ok(!isShellScript(spec.command));
  assert.ok(!isShellScript(spec.args[0]));
  assert.deepEqual(spec.args.slice(1), ['export', '--platform', 'android']);
  assert.equal(spec.options.shell, false);
  assert.equal(spec.options.cwd, projectDir);
});

test('the child environment carries APP_FLAVOR and CI=1 on top of the parent environment', () => {
  for (const flavor of FLAVORS) {
    const env = buildChildEnv(flavor, { KEEP_ME: 'yes', APP_FLAVOR: 'stale', CI: '0' });
    assert.deepEqual(env, { KEEP_ME: 'yes', APP_FLAVOR: flavor, CI: '1' });
  }
  const spec = createSpawnSpec('node', [], {
    flavor: 'internal',
    projectDir,
    baseEnv: { PATH: 'p' },
  });
  assert.deepEqual(spec.options.env, { PATH: 'p', APP_FLAVOR: 'internal', CI: '1' });
});

test('pnpm is resolved from npm_execpath: a JS file runs with Node, a native executable runs directly', () => {
  const js = createSpawnSpec('pnpm', ['--version'], {
    flavor: 'dev',
    projectDir,
    baseEnv: { npm_execpath: 'C:\\tools\\pnpm\\bin\\pnpm.cjs' },
  });
  assert.equal(js.command, process.execPath);
  assert.deepEqual(js.args, ['C:\\tools\\pnpm\\bin\\pnpm.cjs', '--version']);

  const exe = createSpawnSpec('pnpm', ['--version'], {
    flavor: 'dev',
    projectDir,
    baseEnv: { npm_execpath: 'C:\\tools\\pnpm\\pnpm.exe' },
  });
  assert.equal(exe.command, 'C:\\tools\\pnpm\\pnpm.exe');
  assert.deepEqual(exe.args, ['--version']);
  assert.equal(exe.options.shell, false);

  // The standalone pnpm on Linux and macOS has no extension: Node cannot read it as JavaScript.
  const elf = createSpawnSpec('pnpm', ['--version'], {
    flavor: 'dev',
    projectDir,
    baseEnv: { npm_execpath: '/opt/pnpm/pnpm' },
  });
  assert.equal(elf.command, '/opt/pnpm/pnpm');
  assert.deepEqual(elf.args, ['--version']);

  const module = createSpawnSpec('pnpm', ['--version'], {
    flavor: 'dev',
    projectDir,
    baseEnv: { npm_execpath: '/opt/pnpm/bin/pnpm.mjs' },
  });
  assert.equal(module.command, process.execPath);
  assert.deepEqual(module.args, ['/opt/pnpm/bin/pnpm.mjs', '--version']);
});

test('pnpm without npm_execpath, or with a .cmd or .bat file, is a setup error', () => {
  assert.throws(
    () => resolvePnpmEntry({}),
    (error) => {
      return error instanceof SpawnBinError && /npm_execpath/.test(error.message);
    },
  );
  for (const entry of ['C:\\x\\pnpm.cmd', 'C:\\x\\pnpm.BAT', 'C:\\x\\pnpm.ps1']) {
    assert.throws(() => resolvePnpmEntry({ npm_execpath: entry }), SpawnBinError);
  }
});

test('an unknown flavor or an unknown tool is rejected', () => {
  assert.throws(() => buildChildEnv('staging', {}), SpawnBinError);
  assert.throws(
    () => createSpawnSpec('expo', [], { flavor: undefined, projectDir }),
    SpawnBinError,
  );
  assert.throws(() => createSpawnSpec('git', [], { flavor: 'dev', projectDir }), SpawnBinError);
});

test('the environment values reach the child process', async () => {
  const probe =
    'process.stdout.write([process.env.APP_FLAVOR, process.env.CI, process.env.MUTALAA_PROBE].join("|"))';
  for (const flavor of FLAVORS) {
    const { code, stdout } = await runBin('node', ['-e', probe], {
      flavor,
      projectDir,
      baseEnv: { ...process.env, MUTALAA_PROBE: 'ok' },
      spawnOptions: { stdio: 'pipe' },
    });
    assert.equal(code, 0);
    assert.equal(stdout, `${flavor}|1|ok`);
  }
});

test('the Expo CLI starts through its JS entry (no .cmd) and reports a version', async () => {
  const { code, stdout } = await runBin('expo', ['--version'], {
    flavor: 'dev',
    projectDir,
    spawnOptions: { stdio: 'pipe' },
  });
  assert.equal(code, 0);
  assert.match(stdout.trim(), /^[0-9]+\.[0-9]+\.[0-9]+/);
});

test('with-flavor.mjs puts APP_FLAVOR into the child environment and passes the exit code on', () => {
  const probe =
    'process.stdout.write(process.env.APP_FLAVOR + "|" + process.env.CI); process.exit(3)';
  const result = spawnSync(process.execPath, [withFlavor, 'public', 'node', '-e', probe], {
    cwd: projectDir,
    encoding: 'utf8',
    shell: false,
  });
  assert.equal(result.stdout, 'public|1');
  assert.equal(result.status, 3);
});

test('with-flavor.mjs exits with 2 and a message on a usage error', () => {
  const unknownFlavor = spawnSync(process.execPath, [withFlavor, 'staging', 'node', '-v'], {
    cwd: projectDir,
    encoding: 'utf8',
    shell: false,
  });
  assert.equal(unknownFlavor.status, 2);
  assert.match(unknownFlavor.stderr, /staging/);

  const missingTool = spawnSync(process.execPath, [withFlavor, 'dev'], {
    cwd: projectDir,
    encoding: 'utf8',
    shell: false,
  });
  assert.equal(missingTool.status, 2);
  assert.match(missingTool.stderr, /Kullanim/);
});
