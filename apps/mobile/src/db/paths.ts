// Files of the data layer (Depolama yoneticisi 3). The path of a pack is made from its id and version only; no
// function takes a path from outside.
import { Directory, File, Paths } from 'expo-file-system';

export interface PackRef {
  readonly packId: string;
  readonly version: string;
}

// The same patterns as manifest.schema.json: neither can hold a separator or '..'.
const PACK_ID = /^[a-z][a-z0-9-]*$/;
const VERSION = /^[0-9]{4}\.(?:[1-9]|1[0-2])\.(?:0|[1-9][0-9]*)$/;

const PACK_FILE = 'pack.db';

export function isPackRef({ packId, version }: PackRef): boolean {
  return PACK_ID.test(packId) && VERSION.test(version);
}

function folder(name: string): Directory {
  return new Directory(Paths.document, 'mutalaa', name);
}

function ensured(directory: Directory): Directory {
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return directory;
}

export const dbDir = (): Directory => ensured(folder('db'));
export const packsDir = (): Directory => ensured(folder('packs'));
export const tmpDir = (): Directory => ensured(folder('tmp'));

/** Path of the version folder below packs/, as `installed_pack.path` holds it. */
export function packRelativePath(ref: PackRef): string {
  if (!isPackRef(ref)) throw new Error(`Paket adresi gecersiz: ${JSON.stringify(ref)}`);
  return `${ref.packId}/${ref.version}/${PACK_FILE}`;
}

/** Folder of one version. Nothing is created: the installer makes the folder when it moves the file in. */
export function packDir(ref: PackRef): Directory {
  if (!isPackRef(ref)) throw new Error(`Paket adresi gecersiz: ${JSON.stringify(ref)}`);
  return new Directory(folder('packs'), ref.packId, ref.version);
}

export function packFile(ref: PackRef): File {
  return new File(packDir(ref), PACK_FILE);
}

/** SQLite takes plain paths, expo-file-system gives percent-encoded file:// addresses. */
export function nativePath(entry: File | Directory): string {
  return decodeURIComponent(entry.uri.replace(/^file:\/\//, '')).replace(/(.)\/$/, '$1');
}
