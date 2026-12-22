// Reads the JSON output of eas-cli 28.5.0 and keeps the ID of the one build that was started (A21.7).
//
//   node scripts/eas-build-id.mjs [build.json] [--record file]   output of `eas build --no-wait --json`
//   node scripts/eas-build-id.mjs --view view.json [--record file]   output of `eas build:view <id> --json`
//
// Defaults: .tmp/a21/eas-build.json and .tmp/a21/eas-build-id.txt. It never starts a build and never calls
// eas-cli. Exit code: 0 ok, 1 the output fails a check (no ID is given), 2 usage error.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  CheckError,
  UsageError,
  a21Dir,
  git,
  isMain,
  readText,
  resolveInRepo,
  runCli,
} from './lib/repo.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STARTED = ['NEW', 'IN_QUEUE', 'IN_PROGRESS'];
const STATUSES = [...STARTED, 'PENDING_CANCEL', 'FINISHED', 'ERRORED', 'CANCELED'];

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new CheckError(`Cikti gecerli JSON degil: ${error.message}`);
  }
}

const show = (value) => JSON.stringify(value) ?? 'yok';

/** Checks the output of `eas build --no-wait --json` against the local HEAD commit. */
export function parseBuildStart(text, head) {
  const builds = parseJson(text);
  if (!Array.isArray(builds) || builds.length !== 1) {
    throw new CheckError(
      `Tam bir derlemelik dizi bekleniyor (bulunan: ${Array.isArray(builds) ? `${builds.length} oge` : 'dizi degil'}).`,
    );
  }
  const [build] = builds;
  const problems = [];
  if (typeof build?.id !== 'string' || !UUID.test(build.id))
    problems.push(`id UUID degil: ${show(build?.id)}`);
  if (build?.platform !== 'ANDROID')
    problems.push(`platform ANDROID degil: ${show(build?.platform)}`);
  if (build?.buildProfile !== 'development')
    problems.push(`buildProfile development degil: ${show(build?.buildProfile)}`);
  if (!STARTED.includes(build?.status))
    problems.push(`status ${STARTED.join('/')} degil: ${show(build?.status)}`);
  if (build?.gitCommitHash !== head)
    problems.push(`gitCommitHash HEAD (${head}) ile ayni degil: ${show(build?.gitCommitHash)}`);
  if (problems.length > 0) throw new CheckError(problems.join('\n'));
  return { id: build.id, commit: head, startedAt: build.createdAt };
}

/** Checks the output of `eas build:view <id> --json` against the recorded build. */
export function parseBuildView(text, record) {
  const build = parseJson(text);
  if (build === null || typeof build !== 'object' || Array.isArray(build)) {
    throw new CheckError('build:view tek bir nesne basmali.');
  }
  if (build.id !== record.id) {
    throw new CheckError(`id kayitli derleme degil: ${show(build.id)} (kayitli: ${record.id}).`);
  }
  if (build.gitCommitHash !== undefined && build.gitCommitHash !== record.commit) {
    throw new CheckError(`gitCommitHash kayitli commit degil: ${show(build.gitCommitHash)}.`);
  }
  if (!STATUSES.includes(build.status))
    throw new CheckError(`Bilinmeyen durum: ${show(build.status)}`);
  return {
    id: build.id,
    status: build.status,
    buildUrl: build.artifacts?.buildUrl,
    errorMessage: build.error?.message,
  };
}

export const formatRecord = ({ id, commit, startedAt }) =>
  `id=${id}\ncommit=${commit}\nstarted=${startedAt}\n`;

export function parseRecord(text) {
  const values = Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((line) => line.includes('='))
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  );
  if (!UUID.test(values.id ?? '') || !/^[0-9a-f]{40}$/.test(values.commit ?? '')) {
    throw new CheckError('Derleme kaydi bozuk (id ve commit satirlari gerekli).');
  }
  return { id: values.id, commit: values.commit, startedAt: values.started };
}

function parseArguments(args) {
  const options = { record: resolve(a21Dir, 'eas-build-id.txt') };
  const rest = [...args];
  while (rest.length > 0) {
    const arg = rest.shift();
    if (arg === '--record' || arg === '--view') {
      const value = rest.shift();
      if (value === undefined) throw new UsageError(`${arg} bir dosya ister.`);
      options[arg.slice(2)] = resolveInRepo(value);
    } else if (!arg.startsWith('--') && options.input === undefined) {
      options.input = resolveInRepo(arg);
    } else {
      throw new UsageError(
        'Kullanim: node scripts/eas-build-id.mjs [build.json | --view view.json] [--record dosya]',
      );
    }
  }
  if (options.view !== undefined && options.input !== undefined) {
    throw new UsageError('--view ile ikinci bir girdi dosyasi verilmez.');
  }
  return options;
}

function read(file) {
  if (!existsSync(file)) throw new UsageError(`Dosya yok: ${file}`);
  return readText(file);
}

function readRecordedBuild(file) {
  return parseRecord(read(file));
}

if (isMain(import.meta.url)) {
  await runCli((args) => {
    const options = parseArguments(args);
    if (options.view !== undefined) {
      const record = readRecordedBuild(options.record);
      const view = parseBuildView(read(options.view), record);
      console.log(`Derleme: ${view.id}\nDurum: ${view.status}`);
      if (view.status === 'FINISHED') {
        if (!view.buildUrl) throw new CheckError('FINISHED ama artifacts.buildUrl yok.');
        console.log(`APK: ${view.buildUrl}`);
      }
      if (view.status === 'ERRORED' || view.status === 'CANCELED') {
        throw new CheckError(`Derleme ${view.status}: ${view.errorMessage ?? 'ileti yok'}`);
      }
      return;
    }
    const input = options.input ?? resolve(a21Dir, 'eas-build.json');
    const head = git(['rev-parse', 'HEAD']).trim();
    const build = parseBuildStart(read(input), head);
    const record = { ...build, startedAt: build.startedAt ?? new Date().toISOString() };
    mkdirSync(dirname(options.record), { recursive: true });
    writeFileSync(options.record, formatRecord(record), 'utf8');
    console.log(`Derleme: ${record.id}\nCommit: ${record.commit}\nBaslangic: ${record.startedAt}`);
    console.log(`Kayit: ${options.record}`);
  });
}
