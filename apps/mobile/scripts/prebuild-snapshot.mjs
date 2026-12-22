// Copies the current working tree to .tmp/a21/prebuild-src for a local `expo prebuild` (A21.7).
//
//   node scripts/prebuild-snapshot.mjs            make the copy (it stays, for a look by hand)
//   node scripts/prebuild-snapshot.mjs --remove   delete the copy
//
// The file list is `git ls-files --cached --others --exclude-standard`: tracked files and untracked files that
// are not ignored, the set EAS would upload. `git worktree ... HEAD` is not used because HEAD misses the
// uncommitted changes. Every file is hashed in the tree and in the copy; the list goes to
// .tmp/a21/prebuild-src.sha256. The only folder this script ever deletes is .tmp/a21/prebuild-src.
import { createHash } from 'node:crypto';
import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import {
  CheckError,
  UsageError,
  a21Dir,
  git,
  isEnvFile,
  isInside,
  isMain,
  repoRoot,
  runCli,
} from './lib/repo.mjs';

export const SNAPSHOT_DIR = resolve(a21Dir, 'prebuild-src');
export const SUMS_FILE = resolve(a21Dir, 'prebuild-src.sha256');

const samePath = (a, b) =>
  process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** lstat, or null when the path does not exist. */
function lstatOrNull(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/**
 * Throws unless `target` is exactly .tmp/a21/prebuild-src, also after every link on the way has been resolved.
 * A junction at .tmp, a21 or prebuild-src that points elsewhere is refused.
 */
export function assertSnapshotDir(target) {
  if (!samePath(resolve(target), SNAPSHOT_DIR)) {
    throw new CheckError(`Silme reddedildi: ${target} kopya klasoru (${SNAPSHOT_DIR}) degil.`);
  }
  const realRoot = realpathSync.native(repoRoot);
  for (const parts of [['.tmp'], ['.tmp', 'a21'], ['.tmp', 'a21', 'prebuild-src']]) {
    const path = join(repoRoot, ...parts);
    const stat = lstatOrNull(path);
    if (stat === null) return;
    if (
      stat.isSymbolicLink() ||
      !stat.isDirectory() ||
      !samePath(realpathSync.native(path), join(realRoot, ...parts))
    ) {
      throw new CheckError(`Silme reddedildi: ${path} baglanti ya da klasor degil.`);
    }
  }
}

/** Deletes the copy. Junctions inside it (pnpm's node_modules) are removed as links, not followed. */
export function removeSnapshot(target = SNAPSHOT_DIR) {
  assertSnapshotDir(target);
  rmSync(SNAPSHOT_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/** Repository-relative paths ('/' separated) of the files EAS would upload, deleted ones left out. */
export function listSourceFiles() {
  const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    .filter(Boolean);
  const files = [];
  // A file with a merge conflict is listed once per stage.
  for (const path of new Set(listed)) {
    // Checked before anything touches the file: a secret file is never read.
    if (isEnvFile(path)) {
      throw new CheckError(`${path} yok sayilmiyor; .env dosyalari kopyalanmaz (.gitignore).`);
    }
    const stat = lstatOrNull(resolve(repoRoot, path));
    if (stat === null) continue;
    if (!stat.isFile()) {
      throw new CheckError(`${path} duz dosya degil (ic ice git deposu ya da baglanti).`);
    }
    files.push(path);
  }
  return files.sort();
}

function walkFiles(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

function difference(left, right) {
  const other = new Set(right);
  return left.filter((path) => !other.has(path));
}

/** Makes a fresh copy and proves that it equals the working tree. */
export function createSnapshot() {
  removeSnapshot();
  mkdirSync(SNAPSHOT_DIR, { recursive: true });
  const lines = [];
  for (const path of listSourceFiles()) {
    const source = resolve(repoRoot, path);
    const copy = resolve(SNAPSHOT_DIR, path);
    if (!isInside(SNAPSHOT_DIR, copy)) throw new CheckError(`Kopya disina cikan yol: ${path}`);
    mkdirSync(dirname(copy), { recursive: true });
    const expected = sha256(source);
    copyFileSync(source, copy, constants.COPYFILE_EXCL);
    if (sha256(copy) !== expected) throw new CheckError(`SHA-256 farkli: ${path}`);
    lines.push(`${expected} *${path}`);
  }
  writeFileSync(SUMS_FILE, `${lines.join('\n')}\n`, 'utf8');

  // The tree is listed again: the file set of the copy must be the file set of the tree as it is now.
  const tree = listSourceFiles();
  const copied = walkFiles(SNAPSHOT_DIR);
  const missing = difference(tree, copied);
  const extra = difference(copied, tree);
  if (missing.length > 0 || extra.length > 0) {
    throw new CheckError(
      `Kopya agacla ayni degil. Eksik: ${missing.join(', ') || '-'}; fazla: ${extra.join(', ') || '-'}`,
    );
  }
  return {
    dir: SNAPSHOT_DIR,
    total: copied.length,
    mobile: copied.filter((path) => path.startsWith('apps/mobile/')).length,
  };
}

if (isMain(import.meta.url)) {
  await runCli((args) => {
    if (args.length === 1 && args[0] === '--remove') {
      const existed = existsSync(SNAPSHOT_DIR);
      removeSnapshot();
      console.log(existed ? `Silindi: ${SNAPSHOT_DIR}` : 'Silinecek kopya yok.');
      return;
    }
    if (args.length > 0)
      throw new UsageError('Kullanim: node scripts/prebuild-snapshot.mjs [--remove]');
    const { dir, total, mobile } = createSnapshot();
    console.log(`Kopya: ${dir}`);
    console.log(`Dosya: ${total} (apps/mobile: ${mobile}); SHA-256 listesi: ${SUMS_FILE}`);
  });
}
