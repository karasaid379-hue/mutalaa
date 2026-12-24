// Fetches the embedded core pair, assets/db/core.db and core.json, from the signed manifest (A23.5; K-56 item 7).
//
//   MANIFEST_URL=http://localhost:8333/mutalaa/dev/manifest.json node scripts/fetch-core.mjs
//   MANIFEST_FILE=<path below the repository>  reads the manifest from a file instead (for trials)
//   --eas  the EAS hook: a dev build has no way to the local store, so it gets the placeholder when nothing is there
//
// APP_FLAVOR selects the build type and its keys (default dev). The two files change one after the other, so a stop in
// between leaves a pair that does not match; the next run repairs it before anything else. Exit code: 0 only with a
// matching pair, 1 for a failed check or download, 2 for a usage error.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import * as nodeFs from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { verifyManifest } from '../src/packs/manifest-verify.ts';
import { coreFlavor } from './lib/core-flavor.cjs';
import {
  CheckError,
  isMain,
  mobileDir,
  repoRoot,
  resolveInRepo,
  runCli,
  UsageError,
} from './lib/repo.mjs';
import { FLAVORS } from './lib/spawn-bin.mjs';
import { writeFixtureCore } from './make-fixture-core.mjs';

export const ASSET_DIR = resolve(mobileDir, 'assets', 'db');

const IDLE_TIMEOUT_MS = 30_000;
const MAX_MANIFEST_BYTES = 1024 * 1024;

async function hashFile(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

const INFO_TEXTS = ['version', 'sha256', 'manifest_generated_at', 'manifest_digest'];

async function readInfo(path) {
  try {
    const info = JSON.parse(await nodeFs.readFile(path, 'utf8'));
    return INFO_TEXTS.every((key) => typeof info?.[key] === 'string') ? info : null;
  } catch {
    return null; // missing, half-written or without a field
  }
}

const filesOf = (dir) => ({
  db: join(dir, 'core.db'),
  info: join(dir, 'core.json'),
  dbPart: join(dir, 'core.db.part'),
  infoPart: join(dir, 'core.json.part'),
});

/** Brings the folder to a matching pair or to nothing, and returns the info of the pair (null: nothing). */
async function repair(dir, fs) {
  const files = filesOf(dir);
  const actual = await hashFile(files.db).catch(() => null);
  const next = await readInfo(files.infoPart);
  const current = await readInfo(files.info);
  let kept = null;
  if (actual !== null && next?.sha256 === actual) {
    await fs.rename(files.infoPart, files.info); // the run stopped after the database was in place: go forward
    kept = next;
  } else if (actual !== null && current?.sha256 === actual) {
    kept = current;
  }
  const leftovers = [files.dbPart, files.infoPart, ...(kept ? [] : [files.db, files.info])];
  for (const path of leftovers) await fs.rm(path, { force: true });
  return kept;
}

/** GET without redirects; fails when nothing arrives for `idleMs` or the body is longer than `limit`. */
async function* download(url, { fetch, limit, idleMs }) {
  const controller = new AbortController();
  let timer;
  const restart = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => controller.abort(new CheckError(`zaman asimi (${idleMs} ms): ${url}`)),
      idleMs,
    );
  };
  try {
    restart();
    const response = await fetch(url, { redirect: 'manual', signal: controller.signal });
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new CheckError(`HTTP ${response.status}: ${url}`);
    }
    let total = 0;
    for await (const chunk of response.body) {
      restart();
      total += chunk.length;
      if (total > limit) throw new CheckError(`beklenenden buyuk (> ${limit} bayt): ${url}`);
      yield chunk;
    }
  } catch (error) {
    if (error instanceof CheckError) throw error;
    if (controller.signal.reason instanceof CheckError) throw controller.signal.reason;
    throw new CheckError(`indirilemedi: ${url} (${error.cause?.code ?? error.message})`);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

/**
 * Address to download the pack from. Outside dev everything is https and the pack lies below the root of the manifest
 * ({root}/{flavor}/manifest.json). The manifest of the local store names the LAN address of this computer, which
 * changes with the network; so dev asks the server that gave the manifest. The signed digest covers the content.
 */
function packAddress(flavor, manifestUrl, packUrl) {
  if (manifestUrl === undefined) return packUrl;
  const url = new URL(packUrl);
  if (flavor === 'dev') return new URL(url.pathname, manifestUrl).href;
  if (!url.href.startsWith(new URL('..', manifestUrl).href)) {
    throw new CheckError(`Paket adresi manifest kokunun disinda: ${packUrl}`);
  }
  return url.href;
}

/**
 * Makes `dir` hold the core of the manifest and returns its core.json. On any error it throws; the old pair is then
 * untouched, or the next call completes the new one.
 */
export async function fetchCore({
  flavor,
  /** The manifest keys of this build type. */
  keys,
  manifestUrl,
  manifestFile,
  dir = ASSET_DIR,
  fs = nodeFs,
  fetch = globalThis.fetch,
  idleMs = IDLE_TIMEOUT_MS,
}) {
  const files = filesOf(dir);
  await fs.mkdir(dir, { recursive: true });
  const pair = await repair(dir, fs);
  // The pair of another build type is no base for the replay check. It stays until the new one is complete.
  const present = [null, flavor].includes(coreFlavor(files.db)) ? pair : null;

  if (flavor !== 'dev' && manifestUrl !== undefined && !manifestUrl.startsWith('https://')) {
    throw new CheckError('MANIFEST_URL https olmali.');
  }
  let raw;
  if (manifestFile !== undefined) {
    raw = await nodeFs.readFile(manifestFile);
  } else {
    const chunks = [];
    const options = { fetch, limit: MAX_MANIFEST_BYTES, idleMs };
    for await (const chunk of download(manifestUrl, options)) chunks.push(chunk);
    raw = Buffer.concat(chunks);
  }
  const accepted = present && {
    generated_at: present.manifest_generated_at,
    digest: present.manifest_digest,
  };
  const result = verifyManifest(raw, { flavor, keys, accepted });
  if (!result.ok) throw new CheckError(`Manifest reddedildi (${result.reason}): ${result.detail}`);
  const { manifest, digest } = result;
  const core = manifest.packs.find((pack) => pack.pack_id === 'core');
  if (core === undefined) throw new CheckError('Manifestte core yok.');
  const coreUrl = packAddress(flavor, manifestUrl, core.url);

  const info = {
    version: core.version,
    sha256: core.sha256,
    size_bytes: core.size_bytes,
    manifest_generated_at: manifest.generated_at,
    manifest_digest: digest,
    fixture: false,
  };
  const writeInfoPart = () => fs.writeFile(files.infoPart, `${JSON.stringify(info, null, 2)}\n`);

  let databaseMoved = false;
  try {
    // The same database under a newer manifest: only core.json changes.
    if (present?.sha256 !== core.sha256) {
      const hash = createHash('sha256');
      let size = 0;
      const file = await fs.open(files.dbPart, 'w');
      try {
        for await (const chunk of download(coreUrl, { fetch, limit: core.size_bytes, idleMs })) {
          await file.writeFile(chunk);
          hash.update(chunk);
          size += chunk.length;
        }
        await file.sync();
      } finally {
        await file.close();
      }
      if (size !== core.size_bytes) {
        throw new CheckError(`boyut tutmadi: ${size}, beklenen ${core.size_bytes}`);
      }
      if (hash.digest('hex') !== core.sha256) throw new CheckError('sha256 tutmadi.');
      await writeInfoPart();
      await fs.rename(files.dbPart, files.db);
      databaseMoved = true;
      if ((await hashFile(files.db)) !== core.sha256) {
        throw new CheckError('core.db yerine konduktan sonra sha256 tutmadi.');
      }
    } else {
      await writeInfoPart();
    }
    await fs.rename(files.infoPart, files.info);
  } catch (error) {
    // Once the database is in place core.json.part stays: the next run goes forward with it.
    if (!databaseMoved) {
      for (const path of [files.dbPart, files.infoPart]) {
        await fs.rm(path, { force: true }).catch(() => undefined);
      }
    }
    throw error;
  }
  return info;
}

async function main(args) {
  const eas = args.includes('--eas');
  if (args.some((arg) => arg !== '--eas')) throw new UsageError('Kullanim: fetch-core.mjs [--eas]');
  const flavor = process.env.APP_FLAVOR || 'dev';
  if (!FLAVORS.includes(flavor)) throw new UsageError(`APP_FLAVOR gecersiz: ${flavor}`);

  if (eas && flavor === 'dev') {
    await nodeFs.mkdir(ASSET_DIR, { recursive: true });
    if ((await repair(ASSET_DIR, nodeFs)) === null) writeFixtureCore(ASSET_DIR);
    console.log('dev derlemesi: core yerel Metro sunucusundan gelir; indirme yapilmadi.');
    return;
  }

  // `pnpm --filter ... exec` changes the working directory, so a path counts from the repository root.
  const manifestFile = process.env.MANIFEST_FILE
    ? resolveInRepo(resolve(repoRoot, process.env.MANIFEST_FILE))
    : undefined;
  const manifestUrl = process.env.MANIFEST_URL || undefined;
  if (manifestFile === undefined && manifestUrl === undefined) {
    throw new UsageError('MANIFEST_URL (ya da deneme icin MANIFEST_FILE) tanimli degil.');
  }
  const keys = JSON.parse(await nodeFs.readFile(resolve(mobileDir, 'src/packs/keys.json'), 'utf8'));
  const info = await fetchCore({ flavor, keys: keys[flavor], manifestUrl, manifestFile });
  console.log(`core ${info.version} (${info.size_bytes} bayt) hazir, sha256 ${info.sha256}`);
}

if (isMain(import.meta.url)) await runCli(main);
