// Checks what EAS would upload (A21.7).
//
//   node scripts/check-eas-archive.mjs <folder>   the output of `eas build:inspect --stage archive`
//   node scripts/check-eas-archive.mjs --head     without that output: the files of the HEAD commit
//
// The folder must hold no forbidden path, and its file set must equal `git ls-tree -r --name-only HEAD`
// (cli.requireCommit: the archive is a clone of HEAD). The root .git/ folder of that clone is not part of the
// tree and is left out of the comparison. A KFGQPC font is found by its name and, in a folder, by its content too.
// Exit code: 0 clean, 1 findings, 2 usage error.
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import kfgqpc from './lib/kfgqpc.cjs';
import {
  UsageError,
  git,
  isEnvFile,
  isMain,
  repoRoot,
  resolveInRepo,
  runCli,
} from './lib/repo.mjs';

// First match gives the reason. Paths are relative, '/' separated, lower-cased; a folder ends with '/'.
const RULES = [
  [/(^|\/)\.tmp\//, '.tmp/ (gecici dosyalar)'],
  [/(^|\/)node_modules\//, 'node_modules/'],
  [/(^|\/)\.venv\//, '.venv/'],
  [/(^|\/)\.vscode\//, '.vscode/'],
  [/^(pipeline\/)?data\/|(^|\/)data\/(gold|backups|raw|staged|gelen)\//, 'data/ (git disi veri)'],
  [/(^|\/)\.claude\/settings\.local\.json$/, 'yerel Claude ayari'],
  [/\.(apk|aab|jks|keystore|p12)$/, 'derleme ciktisi ya da anahtar deposu'],
  [/(^|\/)credentials\.json$/, 'kimlik bilgisi'],
  [/^apps\/mobile\/(android|ios)\//, 'uretilen yerel klasor'],
];

const KFGQPC_REASON = 'KFGQPC yazi tipi (lisansi belirsiz)';

/** Why a path must not be uploaded, or null. */
export function forbiddenReason(path) {
  if (!path.endsWith('/') && isEnvFile(path)) return '.env dosyasi';
  if (kfgqpc.isKfgqpcPath(path)) return KFGQPC_REASON;
  const lower = path.toLowerCase();
  return RULES.find(([pattern]) => pattern.test(lower))?.[1] ?? null;
}

export function findForbidden(paths) {
  return paths.flatMap((path) => {
    const reason = forbiddenReason(path);
    return reason === null ? [] : [{ path, reason }];
  });
}

/** Files and folders below `root`; links are listed as files and never followed. File contents are not read here. */
function walk(root, prefix = '', result = { files: [], folders: [], bytes: 0 }) {
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const path = `${prefix}${entry.name}`;
    if (path === '.git') continue;
    if (entry.isDirectory()) {
      result.folders.push(`${path}/`);
      walk(root, `${path}/`, result);
    } else {
      result.files.push(path);
      result.bytes += lstatSync(join(root, path)).size;
    }
  }
  return result;
}

/** { path, size } of every file of a commit. */
export function headEntries(revision = 'HEAD', cwd = repoRoot) {
  return git(['ls-tree', '-r', '-l', '-z', '--full-tree', revision], { cwd })
    .split('\0')
    .filter(Boolean)
    .map((record) => {
      const tab = record.indexOf('\t');
      const size = Number(record.slice(0, tab).trim().split(/ +/)[3]);
      return { path: record.slice(tab + 1), size: Number.isFinite(size) ? size : 0 };
    });
}

/** Compares an inspected archive folder with the expected file list. */
export function checkArchive(folder, expected) {
  const { files, folders, bytes } = walk(folder);
  const present = new Set(files);
  const wanted = new Set(expected);
  // A forbidden folder is reported even when it is empty (git would not list it).
  const emptyForbidden = folders.filter(
    (dir) => forbiddenReason(dir) !== null && !files.some((file) => file.startsWith(dir)),
  );
  const renamed = files.filter(
    (path) =>
      forbiddenReason(path) === null &&
      /\.(ttf|otf|ttc)$/i.test(path) &&
      kfgqpc.isKfgqpcFont(readFileSync(join(folder, path))),
  );
  return {
    files: files.length,
    bytes,
    forbidden: [
      ...findForbidden([...files, ...emptyForbidden].sort()),
      ...renamed.map((path) => ({ path, reason: KFGQPC_REASON })),
    ],
    missing: expected.filter((path) => !present.has(path)).sort(),
    extra: files.filter((path) => !wanted.has(path)).sort(),
  };
}

const LIMIT = 30;

function printList(title, lines) {
  if (lines.length === 0) return;
  console.log(`${title} (${lines.length}):`);
  for (const line of lines.slice(0, LIMIT)) console.log(`  ${line}`);
  if (lines.length > LIMIT) console.log(`  ... ve ${lines.length - LIMIT} dosya daha`);
}

const size = (bytes) => `${bytes} bayt (${(bytes / 1024 / 1024).toFixed(2)} MiB)`;

if (isMain(import.meta.url)) {
  await runCli((args) => {
    if (args.length !== 1) {
      throw new UsageError('Kullanim: node scripts/check-eas-archive.mjs <klasor | --head>');
    }
    const entries = headEntries();
    let result;
    if (args[0] === '--head') {
      console.log('Arsiv yok: HEAD commit dosyalari denetleniyor (git ls-tree).');
      result = {
        files: entries.length,
        bytes: entries.reduce((sum, entry) => sum + entry.size, 0),
        forbidden: findForbidden(entries.map((entry) => entry.path)),
        missing: [],
        extra: [],
      };
    } else {
      const folder = resolveInRepo(args[0]);
      if (!existsSync(folder) || !lstatSync(folder).isDirectory()) {
        throw new UsageError(`Arsiv klasoru yok: ${folder}`);
      }
      result = checkArchive(
        folder,
        entries.map((entry) => entry.path),
      );
    }

    console.log(`Dosya: ${result.files}; toplam boyut: ${size(result.bytes)}`);
    printList(
      'Yasak yollar',
      result.forbidden.map(({ path, reason }) => `${path}  [${reason}]`),
    );
    printList('HEAD icinde olup arsivde olmayan', result.missing);
    printList('Arsivde olup HEAD icinde olmayan', result.extra);
    if (result.forbidden.length + result.missing.length + result.extra.length > 0) {
      console.log('Arsiv denetimi basarisiz.');
      process.exitCode = 1;
    } else {
      console.log('Arsiv denetimi temiz.');
    }
  });
}
