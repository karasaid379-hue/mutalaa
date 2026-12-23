// The only place that verifies a manifest (K-56 items 3-5; Icerik paketleri 5). The app and scripts/fetch-core.mjs use
// this same file. Node runs it by removing the types, so: no Expo import, no '@/' import of a value, no enum and no
// parameter property.
//
// The order is fixed: nothing after a failed step runs, and nothing but the signature is read before it is verified.
import * as ed from '@noble/ed25519';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import canonicalize from 'canonicalize';
import type { ManifestRejection } from '../lib/errors';
import validateSchema from './manifest-schema.generated.js';

// Hermes has no WebCrypto; this makes the synchronous functions of the library work.
ed.hashes.sha512 = sha512;

export type ManifestFlavor = 'dev' | 'internal' | 'public';

export interface ManifestPack {
  pack_id: string;
  version: string;
  sha256: string;
  size_bytes: number;
  min_app_version: string;
  depends_on: string[];
  url: string;
  schema_version?: number;
  title?: string;
  bundled?: boolean;
}

export interface Manifest {
  manifest_version: 1;
  flavor: ManifestFlavor;
  release: string;
  generated_at: string;
  packs: ManifestPack[];
  signature: { alg: string; kid: string; value: string };
}

export interface ManifestKey {
  kid: string;
  /** Raw 32 bytes in Base64. */
  public_key: string;
}

/** What the replay check compares: when the manifest was made, and the SHA-256 of its signed bytes. */
export interface ManifestMark {
  generated_at: string;
  digest: string;
}

export type ManifestResult =
  | { ok: true; manifest: Manifest; digest: string }
  /** `detail` is for logs and tests. */
  | { ok: false; reason: ManifestRejection; detail: string };

class Rejected extends Error {
  readonly reason: ManifestRejection;

  constructor(reason: ManifestRejection, detail: string) {
    super(detail);
    this.reason = reason;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Steps 1-3: bytes to a JSON value

/** Strict UTF-8 (RFC 3629): null for a broken, overlong, surrogate or out-of-range sequence. */
export function decodeUtf8(bytes: Uint8Array): string | null {
  const parts: string[] = [];
  let units: number[] = [];
  for (let i = 0; i < bytes.length;) {
    const first = bytes[i]!;
    const length = first < 0x80 ? 1 : first < 0xc2 ? 0 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : 4;
    if (length === 0 || first > 0xf4 || i + length > bytes.length) return null;
    let point = length === 1 ? first : first & (0xff >> (length + 1));
    for (let j = 1; j < length; j += 1) {
      const next = bytes[i + j]!;
      if ((next & 0xc0) !== 0x80) return null;
      point = (point << 6) | (next & 0x3f);
    }
    const least = [0, 0, 0x80, 0x800, 0x10000][length]!;
    if (point < least || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) return null;
    if (point > 0xffff) {
      units.push(0xd800 + ((point - 0x10000) >> 10), 0xdc00 + ((point - 0x10000) & 0x3ff));
    } else {
      units.push(point);
    }
    if (units.length > 4096) {
      parts.push(String.fromCharCode(...units));
      units = [];
    }
    i += length;
  }
  parts.push(String.fromCharCode(...units));
  return parts.join('');
}

const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const TOKEN = /"(?:[^"\\]|\\.)*"|-?[0-9][0-9.eE+-]*|[{}[\],:]/g;

/**
 * Finds what JSON.parse accepts and RFC 8785 does not allow: a repeated key (JSON.parse keeps the last one), a number
 * that a double cannot hold, and a lone surrogate. `text` is known to be valid JSON.
 */
function findJsonProblem(text: string): string | null {
  const objects: (Set<string> | null)[] = []; // null: an array
  let keyNext = false;
  for (const [token] of text.matchAll(TOKEN)) {
    const keys = objects.at(-1);
    if (token === '{') {
      objects.push(new Set());
      keyNext = true;
    } else if (token === '[') {
      objects.push(null);
      keyNext = false;
    } else if (token === '}' || token === ']') {
      objects.pop();
      keyNext = false;
    } else if (token === ',') {
      keyNext = keys instanceof Set;
    } else if (token === ':') {
      keyNext = false;
    } else if (token.startsWith('"')) {
      const value = JSON.parse(token) as string;
      if (LONE_SURROGATE.test(value)) return 'eslesmemis vekil';
      if (keyNext && keys) {
        if (keys.has(value)) return `yinelenen anahtar ${JSON.stringify(value)}`;
        keys.add(value);
      }
    } else {
      const value = Number(token);
      if (!Number.isFinite(value)) return `sonlu olmayan sayi ${token}`;
      if (/^-?[0-9]+$/.test(token) && !Number.isSafeInteger(value)) {
        return `guvenli aralik disinda tamsayi ${token}`;
      }
    }
  }
  return null;
}

/** Parses the bytes as JSON that RFC 8785 can take; throws on anything else. */
export function parseStrictJson(bytes: Uint8Array): unknown {
  const text = decodeUtf8(bytes);
  if (text === null) throw new Rejected('bicim', 'UTF-8 degil');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Rejected('bicim', 'JSON degil');
  }
  const problem = findJsonProblem(text);
  if (problem !== null) throw new Rejected('bicim', problem);
  return value;
}

// ---------------------------------------------------------------------------------------------------------------
// Steps 4-6: the signature

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Canonical Base64 of exactly `length` bytes, or null: right padding, unused bits zero, nothing else allowed. */
export function decodeBase64(text: string, length: number): Uint8Array | null {
  const padding = (3 - (length % 3)) % 3;
  const digits = Math.ceil((length * 8) / 6);
  if (text.length !== digits + padding || text.slice(digits) !== '='.repeat(padding)) return null;
  const bytes = new Uint8Array(length);
  let bits = 0;
  let held = 0;
  let at = 0;
  for (const char of text.slice(0, digits)) {
    const digit = BASE64.indexOf(char);
    if (digit < 0) return null;
    bits = ((bits << 6) | digit) & 0xffff;
    held += 6;
    if (held >= 8) {
      held -= 8;
      bytes[at] = (bits >> held) & 0xff;
      at += 1;
    }
  }
  return (bits & ((1 << held) - 1)) === 0 ? bytes : null;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Checks the shape of `signature` and returns the public key and the signature bytes. */
function readSignature(signature: unknown, keys: readonly ManifestKey[]) {
  const refuse = (detail: string) => new Rejected('imza_gecersiz', detail);
  if (!isObject(signature)) throw refuse('signature nesne degil');
  const names = Object.keys(signature).sort().join(',');
  if (names !== 'alg,kid,value') throw refuse(`signature alanlari ${names}`);
  const { alg, kid, value } = signature;
  if (alg !== 'ed25519') throw refuse(`alg ${JSON.stringify(alg)}`);
  // Only the keys of this build type are given, so the key of another one is as unknown as any other.
  const key = keys.find((each) => each.kid === kid);
  if (key === undefined) throw refuse(`bilinmeyen kid ${JSON.stringify(kid)}`);
  const publicKey = decodeBase64(key.public_key, 32);
  if (publicKey === null) throw refuse(`acik anahtar bozuk: ${key.kid}`);
  const bytes = typeof value === 'string' ? decodeBase64(value, 64) : null;
  if (bytes === null) throw refuse('value 64 baytlik kanonik Base64 degil');
  return { publicKey, bytes };
}

function signatureHolds(signature: Uint8Array, message: Uint8Array, key: Uint8Array): boolean {
  try {
    return ed.verify(signature, message, key, { zip215: false });
  } catch {
    return false; // The library throws when the bytes are not a point of the curve.
  }
}

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

/** RFC 8785 bytes of a JSON value. */
export function canonicalBytes(value: unknown): Uint8Array {
  const text = canonicalize(value);
  if (text === undefined) throw new Rejected('bicim', 'kanonik JSON uretilemedi');
  return new TextEncoder().encode(text);
}

// ---------------------------------------------------------------------------------------------------------------
// Steps 7-8: the format and the rules

const TIME = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]+))?Z$/;

/**
 * Parses an RFC 3339 UTC time; null for a date or an hour that does not exist. As in RFC 3339 a leap second is
 * allowed at 23:59 only; it counts as the first second of the next day.
 */
export function parseUtc(text: string): { ms: number; fraction: string } | null {
  const match = TIME.exec(text);
  if (match === null) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Date.UTC would read the years 0-99 as 1900-1999.
  const leap = hour === 23 && minute === 59 && second === 60;
  date.setUTCHours(hour, minute, leap ? 59 : second);
  const exists =
    year > 0 &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    (leap || date.getUTCSeconds() === second);
  return exists
    ? { ms: date.getTime() + (leap ? 1000 : 0), fraction: (match[7] ?? '').replace(/0+$/, '') }
    : null;
}

/** Order of two valid UTC times as points in time, not as text ('...:00Z' equals '...:00.0Z'). */
export function compareUtc(a: string, b: string): number {
  const left = parseUtc(a);
  const right = parseUtc(b);
  if (left === null || right === null) throw new Error('Zaman bicimi gecersiz.');
  if (left.ms !== right.ms) return left.ms - right.ms;
  return left.fraction === right.fraction ? 0 : left.fraction < right.fraction ? -1 : 1;
}

/** The format: manifest.schema.json, and the calendar check that the schema leaves to `format: date-time`. */
export function findFormatProblem(value: unknown): string | null {
  if (!validateSchema(value)) {
    const error = validateSchema.errors?.[0];
    return `${error?.instancePath ?? ''} ${error?.message ?? ''}`.trim();
  }
  const { generated_at } = value as Manifest;
  return parseUtc(generated_at) === null ? `generated_at ${generated_at}` : null;
}

function checkRules(manifest: Manifest, flavor: ManifestFlavor): void {
  const refuse = (detail: string) => new Rejected('bicim', detail);
  if (manifest.flavor !== flavor) throw refuse(`flavor ${manifest.flavor}, beklenen ${flavor}`);
  const ids = new Set(manifest.packs.map((pack) => pack.pack_id));
  if (ids.size !== manifest.packs.length) throw refuse('yinelenen pack_id');
  for (const { pack_id, depends_on, url } of manifest.packs) {
    if (depends_on.some((id) => id === pack_id || !ids.has(id))) {
      throw refuse(`${pack_id}: depends_on karsiliksiz`);
    }
    // The local store of the dev build has no certificate.
    if (flavor !== 'dev' && !url.startsWith('https://')) throw refuse(`${pack_id}: https degil`);
  }
}

function checkReplay(incoming: ManifestMark, accepted: ManifestMark): void {
  const order = compareUtc(incoming.generated_at, accepted.generated_at);
  if (order < 0) throw new Rejected('eski', `${incoming.generated_at} < ${accepted.generated_at}`);
  if (order === 0 && incoming.digest !== accepted.digest) {
    throw new Rejected('cakisma', `ayni zaman, farkli icerik: ${incoming.generated_at}`);
  }
}

// ---------------------------------------------------------------------------------------------------------------

export interface VerifyOptions {
  flavor: ManifestFlavor;
  /** The keys of this build type only. */
  keys: readonly ManifestKey[];
  /** The newest manifest that was accepted before; null when there is none. */
  accepted: ManifestMark | null;
}

export function verifyManifest(raw: Uint8Array, options: VerifyOptions): ManifestResult {
  try {
    const value = parseStrictJson(raw);
    if (!isObject(value)) throw new Rejected('bicim', 'nesne degil');
    if (!Object.hasOwn(value, 'signature')) throw new Rejected('imzasiz', 'signature yok');
    const { publicKey, bytes } = readSignature(value.signature, options.keys);

    const signed = { ...value };
    delete signed.signature;
    const message = canonicalBytes(signed);
    if (!signatureHolds(bytes, message, publicKey)) {
      throw new Rejected('imza_gecersiz', 'imza tutmadi');
    }

    const problem = findFormatProblem(value);
    if (problem !== null) throw new Rejected('bicim', problem);
    const manifest = value as unknown as Manifest;
    checkRules(manifest, options.flavor);
    const digest = toHex(sha256(message));
    if (options.accepted !== null) {
      checkReplay({ generated_at: manifest.generated_at, digest }, options.accepted);
    }
    return { ok: true, manifest, digest };
  } catch (error) {
    if (error instanceof Rejected) {
      return { ok: false, reason: error.reason, detail: error.message };
    }
    throw error;
  }
}
