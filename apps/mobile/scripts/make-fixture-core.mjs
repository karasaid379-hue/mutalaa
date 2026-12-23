// Writes the synthetic placeholder core (K-56 item 7).
//
//   node scripts/make-fixture-core.mjs     to test/fixtures/core/, for `verify` (MUTALAA_FIXTURE_CORE=1)
//
// The EAS hook of a dev build writes the same pair to assets/db/ (fetch-core.mjs --eas). `fixture: true` in core.json
// makes the internal and public builds refuse it.
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, mobileDir } from './lib/repo.mjs';
import { buildSyntheticPack } from './lib/synthetic-pack.ts';

export const FIXTURE_DIR = resolve(mobileDir, 'test', 'fixtures', 'core');

export function writeFixtureCore(dir) {
  const ddlDir = dirname(
    fileURLToPath(import.meta.resolve('@mutalaa/content-schema/sql/paketler.json')),
  );
  // Older than every real version and manifest, so that any of them replaces it.
  const pack = buildSyntheticPack(ddlDir, join(dir, 'core.db'), { version: '2000.1.1' });
  const info = {
    version: pack.version,
    sha256: pack.sha256,
    size_bytes: pack.size_bytes,
    manifest_generated_at: '2000-01-01T00:00:00Z',
    manifest_digest: '0'.repeat(64),
    fixture: true,
  };
  writeFileSync(join(dir, 'core.json'), `${JSON.stringify(info, null, 2)}\n`);
  return info;
}

if (isMain(import.meta.url)) {
  writeFixtureCore(FIXTURE_DIR);
  console.log(`Sentetik yer tutucu core yazildi: ${FIXTURE_DIR}`);
}
