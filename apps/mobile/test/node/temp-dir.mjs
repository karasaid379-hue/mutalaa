// Temporary folders of the Node tests: always new, always below .tmp/a21/ of the project.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { after } from 'node:test';
import { a21Dir } from '../../scripts/lib/repo.mjs';

/** Creates a folder that is removed when the tests of the calling file have run. */
export function tempDir(label) {
  mkdirSync(a21Dir, { recursive: true });
  const dir = mkdtempSync(resolve(a21Dir, `test-${label}-`));
  // Only ever the folder made above.
  after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  return dir;
}

export function writeTree(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}
