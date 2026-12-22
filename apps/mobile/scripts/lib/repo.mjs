// Shared helpers of the A21.7 build scripts: project paths, git, text files and the command line wrapper.
// Exit codes of the scripts that use runCli: 0 passed, 1 a check failed, 2 usage or setup error.
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SpawnBinError } from './spawn-bin.mjs';

export const mobileDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const repoRoot = resolve(mobileDir, '..', '..');
/** Copies, lists and build evidence of A21 (git-ignored). */
export const a21Dir = resolve(repoRoot, '.tmp', 'a21');

/** A check did not pass: exit code 1. */
export class CheckError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CheckError';
  }
}

/** Wrong arguments or a missing input: exit code 2. */
export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

/** Runs git without a shell and returns its stdout. */
export function git(args, { cwd = repoRoot } = {}) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw new CheckError(`git baslatilamadi: ${result.error.message}`);
  if (result.status !== 0) {
    throw new CheckError(`git ${args.join(' ')} basarisiz: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

/** True when `child` lies below `parent` (not equal to it). */
export function isInside(parent, child) {
  const path = relative(parent, child);
  return path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

/** Resolves a command line path against the working directory; it must lie inside the repository. */
export function resolveInRepo(path) {
  const full = resolve(path);
  if (!isInside(repoRoot, full)) {
    throw new UsageError(`Yol proje klasorunun icinde olmali: ${path}`);
  }
  return full;
}

/** .env and .env.* files hold secrets; only the .env.example files may travel. */
export function isEnvFile(path) {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  return name !== '.env.example' && (name === '.env' || name.startsWith('.env.'));
}

/** UTF-8 text, with or without BOM. Windows PowerShell 5.1 redirects to UTF-16LE, so that is read too. */
export function readText(file) {
  const bytes = readFileSync(file);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  return bytes.subarray(start).toString('utf8');
}

/** True when the module was started with `node <file>`, false when it was imported. */
export function isMain(moduleUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  const normalize = (file) => {
    const real = realpathSync.native(file);
    // Drive letter and folder case may differ between the two spellings on Windows.
    return process.platform === 'win32' ? real.toLowerCase() : real;
  };
  try {
    return normalize(resolve(entry)) === normalize(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

/** Runs the command line part of a script and turns thrown errors into exit codes. */
export async function runCli(main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = error instanceof UsageError || error instanceof SpawnBinError ? 2 : 1;
  }
}
