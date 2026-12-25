// Full local verification of the mobile app (A21.2): builds the workspace packages and the dev, internal and public
// bundles, then runs the Node tests. The bundles hold the synthetic core (A23.5), so no local store is needed;
// assets/db must be the same before and after. No bundle and no file of the git index may hold the KFGQPC font.
//
//   pnpm --filter @mutalaa/mobile run verify
//
// The Node tests (test/node/*.test.mjs) read the bundles in dist/ (A21.6). Exit code: 0 when every step
// passed, otherwise the exit code of the failed step; 2 for a setup error.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findKfgqpcFonts } from './lib/find-kfgqpc.mjs';
import { SpawnBinError, runBin } from './lib/spawn-bin.mjs';
import { FIXTURE_DIR, writeFixtureCore } from './make-fixture-core.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Exports one bundle; --clear so that a stale Metro cache cannot answer for the current source. */
const bundleStep = (flavor) => ({
  title: `${flavor} bundle`,
  tool: 'expo',
  flavor,
  fixtureCore: true,
  args: ['export', '--clear', '--platform', 'android', '--output-dir', `dist/${flavor}`],
});

const steps = [
  {
    title: 'workspace packages',
    tool: 'pnpm',
    flavor: 'dev',
    args: ['--filter', '@mutalaa/mobile^...', 'build'],
  },
  bundleStep('dev'),
  bundleStep('internal'),
  bundleStep('public'),
  {
    title: 'node tests',
    tool: 'node',
    flavor: 'dev',
    // A glob, not the folder: since Node 22 `node --test <folder>` treats the folder as a file and fails.
    args: ['--test', 'test/node/*.test.mjs'],
  },
];

/** Names and digests of the files in assets/db. */
function assetDbState() {
  const dir = resolve(projectDir, 'assets', 'db');
  if (!existsSync(dir)) return 'yok';
  return readdirSync(dir)
    .sort()
    .map((name) => {
      const digest = createHash('sha256').update(readFileSync(resolve(dir, name)));
      return `${name} ${digest.digest('hex')}`;
    })
    .join('\n');
}

const assetsBefore = assetDbState();
try {
  writeFixtureCore(FIXTURE_DIR);
  for (const step of steps) {
    console.log(`\n[verify] ${step.title}`);
    const { code } = await runBin(step.tool, step.args, {
      flavor: step.flavor,
      projectDir,
      baseEnv: step.fixtureCore ? { ...process.env, MUTALAA_FIXTURE_CORE: '1' } : process.env,
    });
    if (code !== 0) {
      console.error(`[verify] ${step.title} basarisiz (cikis kodu ${code}).`);
      process.exitCode = code;
      break;
    }
  }
  if (assetDbState() !== assetsBefore) throw new Error('[verify] assets/db degisti.');
  // Only when every bundle is there; a failed step has already set the exit code.
  if (!process.exitCode) {
    const fonts = findKfgqpcFonts(['dev', 'internal', 'public'].map((name) => `dist/${name}`));
    if (fonts.length > 0) throw new Error(`[verify] KFGQPC yazi tipi bulundu: ${fonts.join(', ')}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = error instanceof SpawnBinError ? 2 : 1;
}
