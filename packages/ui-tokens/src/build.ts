// pnpm --filter @mutalaa/ui-tokens build: empties dist/ and writes the outputs of generate.ts into it. tsc runs
// afterwards (package.json). A broken token leaves dist/ empty, so no old output can be used by mistake.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { generate } from './generate';

const readJson = (name: string): object =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')) as object;
const dist = new URL('../dist/', import.meta.url);

rmSync(dist, { recursive: true, force: true });
try {
  const files = generate(readJson('./tokens.json'), readJson('./schema.json'));
  mkdirSync(dist, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(new URL(name, dist), content, 'utf8');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
