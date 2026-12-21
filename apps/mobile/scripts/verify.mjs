// Full local verification of the mobile app (A21.2): builds the dev and public bundles, then runs the Node tests.
//
//   pnpm --filter @mutalaa/mobile run verify
//
// The Node tests (test/node/*.test.mjs) read the bundles in dist/ (A21.6). Exit code: 0 when every step
// passed, otherwise the exit code of the failed step; 2 for a setup error.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SpawnBinError, runBin } from './lib/spawn-bin.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const steps = [
  {
    title: 'dev bundle',
    tool: 'expo',
    flavor: 'dev',
    args: ['export', '--platform', 'android', '--output-dir', 'dist/dev'],
  },
  {
    title: 'public bundle',
    tool: 'expo',
    flavor: 'public',
    args: ['export', '--platform', 'android', '--output-dir', 'dist/public'],
  },
  {
    title: 'node tests',
    tool: 'node',
    flavor: 'dev',
    // A glob, not the folder: since Node 22 `node --test <folder>` treats the folder as a file and fails.
    args: ['--test', 'test/node/*.test.mjs'],
  },
];

try {
  for (const step of steps) {
    console.log(`\n[verify] ${step.title}`);
    const { code } = await runBin(step.tool, step.args, { flavor: step.flavor, projectDir });
    if (code !== 0) {
      console.error(`[verify] ${step.title} basarisiz (cikis kodu ${code}).`);
      process.exitCode = code;
      break;
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = error instanceof SpawnBinError ? 2 : 1;
}
