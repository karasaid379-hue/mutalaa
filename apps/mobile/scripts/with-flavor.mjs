// Runs a command with APP_FLAVOR set in the child's environment (A21.2).
//
//   node scripts/with-flavor.mjs <dev|internal|public> <expo|pnpm|node> [arguments...]
//
// Example (export:public): node scripts/with-flavor.mjs public expo export --platform android --output-dir dist/public
// Exit code: that of the child; 2 for a usage or setup error.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAVORS, SpawnBinError, runBin } from './lib/spawn-bin.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [flavor, tool, ...args] = process.argv.slice(2);

try {
  if (!flavor || !tool) {
    throw new SpawnBinError(
      `Kullanim: node scripts/with-flavor.mjs <${FLAVORS.join('|')}> <komut> [argumanlar...]`,
    );
  }
  const { code } = await runBin(tool, args, { flavor, projectDir });
  process.exitCode = code;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = error instanceof SpawnBinError ? 2 : 1;
}
