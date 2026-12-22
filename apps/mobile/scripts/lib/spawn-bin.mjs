// Child process helper for the mobile scripts (A21.2).
//
// pnpm runs package scripts through cmd.exe on Windows, and `APP_FLAVOR=public expo ...` does not work there.
// Node >= 20.12 also refuses to start .cmd and .bat files without `shell: true` (EINVAL), and a shell brings its
// own quoting rules. So no .cmd file is ever started: the JavaScript entry point of the tool is resolved and run
// with the current Node binary, with `shell: false`. The environment is passed as an object, never as a prefix
// on the command line, so the same command works in Git Bash, cmd.exe and PowerShell.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, resolve } from 'node:path';

export const FLAVORS = ['dev', 'internal', 'public'];

/** Raised for usage and setup errors; scripts exit with code 2 on it. */
export class SpawnBinError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SpawnBinError';
  }
}

const SHELL_SCRIPT_EXTENSIONS = new Set(['.cmd', '.bat', '.ps1']);

function assertNotShellScript(file) {
  if (SHELL_SCRIPT_EXTENSIONS.has(extname(file).toLowerCase())) {
    throw new SpawnBinError(
      `${file} bir kabuk betigi (.cmd, .bat ya da .ps1); kabuksuz baslatilamaz. JS giris dosyasi gerekli.`,
    );
  }
}

export function assertFlavor(flavor) {
  if (!FLAVORS.includes(flavor)) {
    throw new SpawnBinError(
      `Gecersiz derleme turu: ${String(flavor)} (beklenen: ${FLAVORS.join(', ')}).`,
    );
  }
}

/** Environment of every child process: the parent's, plus APP_FLAVOR and CI=1 (turns prompts off). */
export function buildChildEnv(flavor, baseEnv = process.env) {
  assertFlavor(flavor);
  return { ...baseEnv, APP_FLAVOR: flavor, CI: '1' };
}

/** JS entry point of the Expo CLI, read from `bin.expo` in expo/package.json. */
export function resolveExpoEntry(projectDir) {
  const require = createRequire(resolve(projectDir, 'package.json'));
  let packageJsonPath;
  try {
    packageJsonPath = require.resolve('expo/package.json');
  } catch {
    throw new SpawnBinError('expo paketi bulunamadi; once `pnpm install` calistirin.');
  }
  const { bin } = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  const relative = typeof bin === 'string' ? bin : bin?.expo;
  if (typeof relative !== 'string') {
    throw new SpawnBinError('expo/package.json icinde bin.expo alani yok.');
  }
  const entry = resolve(dirname(packageJsonPath), relative);
  assertNotShellScript(entry);
  return entry;
}

/**
 * pnpm: scripts run under pnpm, which sets npm_execpath. It is the JS file of pnpm (run with Node) or, for the
 * standalone pnpm 12 build, a native executable (started directly). Without it the script cannot find pnpm.
 */
export function resolvePnpmEntry(env = process.env) {
  const entry = env.npm_execpath;
  if (!entry) {
    throw new SpawnBinError(
      'npm_execpath tanimli degil; bu betik `pnpm run` altinda calistirilmali.',
    );
  }
  assertNotShellScript(entry);
  return entry;
}

/**
 * Pure description of a child process: command, arguments and spawn options. Nothing is started here.
 * Supported tools: expo, pnpm and node (the current Node binary).
 */
export function createSpawnSpec(name, args, { flavor, projectDir, baseEnv = process.env } = {}) {
  const env = buildChildEnv(flavor, baseEnv);
  let command;
  let prefix = [];
  switch (name) {
    case 'expo':
      command = process.execPath;
      prefix = [resolveExpoEntry(projectDir)];
      break;
    case 'pnpm': {
      // A JavaScript entry point runs with Node. Anything else is the standalone build, a native executable:
      // pnpm.exe on Windows, a file without an extension on Linux and macOS.
      const entry = resolvePnpmEntry(baseEnv);
      if (/\.[cm]?js$/i.test(entry)) {
        command = process.execPath;
        prefix = [entry];
      } else {
        command = entry;
      }
      break;
    }
    case 'node':
      command = process.execPath;
      break;
    default:
      throw new SpawnBinError(
        `Bilinmeyen komut: ${String(name)} (desteklenenler: expo, pnpm, node).`,
      );
  }
  return {
    command,
    args: [...prefix, ...args],
    options: { cwd: projectDir, env, stdio: 'inherit', shell: false, windowsHide: true },
  };
}

/**
 * Starts the process of a spec and resolves with its exit code. With `stdio: 'pipe'` in `overrides` the
 * output is collected too. A signal counts as exit code 1.
 */
export function runSpec(spec, overrides = {}) {
  const options = { ...spec.options, ...overrides };
  return new Promise((resolvePromise, reject) => {
    const child = spawn(spec.command, spec.args, options);
    let stdout = '';
    let stderr = '';
    child.stdout?.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
    child.stderr?.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
    child.once('error', reject);
    child.once('close', (code) => resolvePromise({ code: code ?? 1, stdout, stderr }));
  });
}

/** Resolves the tool, starts it and resolves with { code, stdout, stderr }. */
export function runBin(name, args, config) {
  return runSpec(createSpawnSpec(name, args, config), config?.spawnOptions);
}
