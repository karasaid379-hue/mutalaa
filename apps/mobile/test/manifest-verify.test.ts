// Tests for src/packs/manifest-verify.ts (A23.4; K-56 items 3-5).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as ed from '@noble/ed25519';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import keys from '../src/packs/keys.json';
import {
  canonicalBytes,
  compareUtc,
  decodeBase64,
  decodeUtf8,
  findFormatProblem,
  parseStrictJson,
  parseUtc,
  verifyManifest,
  type ManifestMark,
  type VerifyOptions,
} from '../src/packs/manifest-verify';
import { bytesOf, signManifest, TEST_KEY, unsignedManifest, type Json } from './support/manifests';

jest.mock('@noble/ed25519', () => {
  const actual = jest.requireActual<typeof import('@noble/ed25519')>('@noble/ed25519');
  return { ...actual, hashes: actual.hashes, verify: jest.fn(actual.verify) };
});

const SCHEMA_DIR = dirname(require.resolve('@mutalaa/content-schema/manifest.schema.json'));
const fixture = (name: string) => readFileSync(resolve(SCHEMA_DIR, 'test/fixtures', name));
const DEV_MANIFEST = readFileSync(resolve(__dirname, 'fixtures/manifest/dev-2026.12.1.json'));

const OPTIONS: VerifyOptions = { flavor: 'dev', keys: [TEST_KEY], accepted: null };
const verify = (value: unknown, options: Partial<VerifyOptions> = {}) =>
  verifyManifest(value instanceof Uint8Array ? value : bytesOf(value), { ...OPTIONS, ...options });
const rejected = (reason: string, detail: RegExp) => ({
  ok: false,
  reason,
  detail: expect.stringMatching(detail),
});

const signatureCheck = jest.mocked(ed.verify);
beforeEach(() => {
  signatureCheck.mockClear();
});

describe('signature', () => {
  it('accepts a signed manifest and gives the SHA-256 of its signed bytes', () => {
    const body = unsignedManifest();
    const digest = createHash('sha256').update(canonicalBytes(body)).digest('hex');
    expect(verify(signManifest(body))).toMatchObject({ ok: true, digest, manifest: body });
  });

  it('does not depend on the order of the keys or on white space', () => {
    const signed = signManifest(unsignedManifest());
    const reversed = Object.fromEntries(Object.entries(signed).reverse());
    expect(verify(JSON.stringify(reversed, null, 4))).toMatchObject({ ok: true });
  });

  it('accepts the signed fixture of the Publisher (A13)', () => {
    const { kid, public_key_base64: public_key } = JSON.parse(
      fixture('imza/test-acik-anahtar.json').toString('utf8'),
    ) as { kid: string; public_key_base64: string };
    const raw = new Uint8Array(fixture('imza/ornek-manifest.imzali.json'));
    expect(verify(raw, { keys: [{ kid, public_key }] })).toMatchObject({ ok: true });
  });

  it('accepts a manifest that the Publisher made for dev, with the embedded key', () => {
    expect(verify(new Uint8Array(DEV_MANIFEST), { keys: keys.dev })).toMatchObject({ ok: true });
  });

  it('rejects it in the other build types, whose key lists are their own', () => {
    for (const flavor of ['internal', 'public'] as const) {
      expect(verify(new Uint8Array(DEV_MANIFEST), { flavor, keys: keys[flavor] })).toEqual(
        rejected('imza_gecersiz', /bilinmeyen kid "dev-2026-1"/),
      );
    }
    expect(signatureCheck).not.toHaveBeenCalled();
  });

  it('keeps test keys out of the app', () => {
    const kids = Object.entries(keys).flatMap(([flavor, list]) =>
      (list as { kid: string }[]).map(({ kid }) => [flavor, kid]),
    );
    for (const [flavor, kid] of kids) expect(kid).toMatch(new RegExp(`^${flavor}-[0-9]{4}-`));
  });

  it('rejects a manifest without a signature', () => {
    expect(verify(unsignedManifest())).toEqual(rejected('imzasiz', /signature yok/));
  });

  it('rejects changed content and a changed signature', () => {
    const signed = signManifest(unsignedManifest());
    expect(verify({ ...signed, release: '2026.12.2' })).toEqual(
      rejected('imza_gecersiz', /imza tutmadi/),
    );
    const other = signManifest(unsignedManifest({ release: '2026.12.2' })).signature;
    expect(verify({ ...signed, signature: other })).toEqual(
      rejected('imza_gecersiz', /imza tutmadi/),
    );
  });

  it('does not read the format of a manifest whose signature does not hold', () => {
    const signed = signManifest(unsignedManifest());
    expect(verify({ ...signed, packs: 'bozuk' })).toMatchObject({ reason: 'imza_gecersiz' });
  });
});

describe('what never reaches the signature check', () => {
  const signed = signManifest(unsignedManifest());
  const text = JSON.stringify(signed);
  const value = (signed.signature as { value: string }).value;
  const withSignature = (changes: Json) => ({
    ...signed,
    signature: { ...(signed.signature as Json), ...changes },
  });
  const cut = Buffer.from(text, 'utf8');

  it.each<[string, unknown, string, RegExp]>([
    [
      'a repeated key',
      text.replace('"flavor":"dev"', '"flavor":"public","flavor":"dev"'),
      'bicim',
      /yinelenen anahtar "flavor"/,
    ],
    [
      'a repeated key with the same value',
      text.replace('"flavor":"dev"', '"flavor":"dev","flavor":"dev"'),
      'bicim',
      /yinelenen anahtar/,
    ],
    [
      'a repeated key written with an escape',
      text.replace('"flavor":"dev"', '"flavor":"dev","fl\\u0061vor":"dev"'),
      'bicim',
      /yinelenen anahtar/,
    ],
    [
      'a repeated key in a pack row',
      text.replace('"size_bytes":10', '"size_bytes":10,"size_bytes":11'),
      'bicim',
      /yinelenen anahtar "size_bytes"/,
    ],
    [
      'broken UTF-8',
      new Uint8Array(Buffer.concat([cut.subarray(0, 40), Buffer.from([0xff]), cut.subarray(40)])),
      'bicim',
      /UTF-8/,
    ],
    ['a byte order mark', `\ufeff${text}`, 'bicim', /JSON degil/],
    ['cut-off JSON', text.slice(0, -5), 'bicim', /JSON degil/],
    ['an array', '[]', 'bicim', /nesne degil/],
    [
      'a lone surrogate in a value',
      text.replace('"release":"', '"not":"\\ud800","release":"'),
      'bicim',
      /vekil/,
    ],
    [
      'a lone surrogate in a key',
      text.replace('"release":"', '"\\udc00":1,"release":"'),
      'bicim',
      /vekil/,
    ],
    [
      'an integer that a double cannot hold',
      text.replace('"size_bytes":10', '"size_bytes":9007199254740993'),
      'bicim',
      /tamsayi/,
    ],
    ['an infinite number', text.replace('"size_bytes":10', '"size_bytes":1e400'), 'bicim', /sonlu/],
    ['another algorithm', withSignature({ alg: 'none' }), 'imza_gecersiz', /alg "none"/],
    ['another case of alg', withSignature({ alg: 'Ed25519' }), 'imza_gecersiz', /alg/],
    ['an unknown kid', withSignature({ kid: 'yok-2026-1' }), 'imza_gecersiz', /bilinmeyen kid/],
    ['an extra signature field', withSignature({ ek: 1 }), 'imza_gecersiz', /signature alanlari/],
    ['a null signature', { ...signed, signature: null }, 'imza_gecersiz', /nesne degil/],
    ['63 bytes', withSignature({ value: 'A'.repeat(84) }), 'imza_gecersiz', /64 bayt/],
    ['65 bytes', withSignature({ value: `${'A'.repeat(87)}=` }), 'imza_gecersiz', /64 bayt/],
    ['no padding', withSignature({ value: value.slice(0, 86) }), 'imza_gecersiz', /64 bayt/],
    ['white space', withSignature({ value: ` ${value.slice(1)}` }), 'imza_gecersiz', /64 bayt/],
    [
      'the URL alphabet',
      withSignature({ value: `_${value.slice(1)}` }),
      'imza_gecersiz',
      /64 bayt/,
    ],
    [
      'unused bits that are not zero',
      withSignature({ value: `${'A'.repeat(85)}B==` }),
      'imza_gecersiz',
      /64 bayt/,
    ],
    ['a number', withSignature({ value: 1 }), 'imza_gecersiz', /64 bayt/],
  ])('%s', (_name, input, reason, detail) => {
    expect(verify(input)).toEqual(rejected(reason, detail));
    expect(signatureCheck).not.toHaveBeenCalled();
  });
});

describe('format and rules, after the signature', () => {
  const pack = (unsignedManifest().packs as Json[])[0]!;

  it.each<[string, Json, RegExp]>([
    ['the schema', { release: 'x' }, /\/release/],
    ['the calendar', { generated_at: '2026-02-30T00:00:00Z' }, /generated_at/],
    ['the build type', { flavor: 'internal' }, /flavor internal/],
    ['a repeated pack', { packs: [pack, pack] }, /yinelenen pack_id/],
    ['an unlisted dependency', { packs: [{ ...pack, depends_on: ['yok'] }] }, /depends_on/],
    ['a dependency on itself', { packs: [{ ...pack, depends_on: ['core'] }] }, /depends_on/],
  ])('rejects a signed manifest that breaks %s', (_name, changes, detail) => {
    expect(verify(signManifest(unsignedManifest(changes)))).toEqual(rejected('bicim', detail));
    expect(signatureCheck).toHaveBeenCalledTimes(1);
  });

  it('allows http addresses in dev only', () => {
    const http = { packs: [{ ...pack, url: 'http://ornek.invalid/a.db' }] };
    expect(verify(signManifest(unsignedManifest(http)))).toMatchObject({ ok: true });
    const internal = signManifest(unsignedManifest({ ...http, flavor: 'internal' }));
    expect(verify(internal, { flavor: 'internal' })).toEqual(rejected('bicim', /https degil/));
  });
});

describe('replay', () => {
  const at = (generated_at: string, release = '2026.12.1') => {
    const result = verify(signManifest(unsignedManifest({ generated_at, release })));
    if (!result.ok) throw new Error(result.detail);
    const mark: ManifestMark = { generated_at, digest: result.digest };
    return { signed: signManifest(unsignedManifest({ generated_at, release })), mark };
  };
  const now = at('2026-12-02T00:00:00Z');

  it('rejects an older manifest', () => {
    expect(verify(at('2026-12-01T23:59:59Z').signed, { accepted: now.mark })).toEqual(
      rejected('eski', /2026-12-01/),
    );
  });
  it('accepts the same manifest again', () => {
    expect(verify(now.signed, { accepted: now.mark })).toMatchObject({ ok: true });
  });
  it('rejects other content with the same time', () => {
    expect(verify(at('2026-12-02T00:00:00Z', '2026.12.2').signed, { accepted: now.mark })).toEqual(
      rejected('cakisma', /ayni zaman/),
    );
    expect(verify(at('2026-12-02T00:00:00.0Z').signed, { accepted: now.mark })).toEqual(
      rejected('cakisma', /ayni zaman/),
    );
  });
  it('accepts a newer manifest, also when its text sorts lower', () => {
    expect(verify(at('2026-12-02T00:00:01Z').signed, { accepted: now.mark })).toMatchObject({
      ok: true,
    });
    // As text '...00.5Z' comes before '...00Z'.
    expect(verify(at('2026-12-02T00:00:00.5Z').signed, { accepted: now.mark })).toMatchObject({
      ok: true,
    });
  });
});

describe('shared vectors: manifest/schema.jsonl', () => {
  const file = resolve(__dirname, '../../../shared/test-vectors/manifest/schema.jsonl');
  const rows = readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map(
      (line) => JSON.parse(line) as { id: string; input: unknown; expected: { valid: boolean } },
    );

  it.each(rows.map((row) => [row.id, row] as const))('%s', (_id, { input, expected }) => {
    expect(findFormatProblem(input) === null).toBe(expected.valid);
  });
});

describe('RFC 8785', () => {
  it.each(['arrays', 'french', 'structures', 'unicode', 'values', 'weird'])(
    'gives the published bytes: %s',
    (name) => {
      const value = parseStrictJson(new Uint8Array(fixture(`jcs/input/${name}.json`)));
      const expected = fixture(`jcs/output/${name}.json`);
      expect(Buffer.from(canonicalBytes(value)).equals(expected)).toBe(true);
    },
  );
});

describe('decoders', () => {
  it('decodeUtf8 agrees with a fatal TextDecoder', () => {
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const reference = (bytes: Uint8Array) => {
      try {
        return decoder.decode(bytes);
      } catch {
        return null;
      }
    };
    const edges = [
      0x00, 0x41, 0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xed,
      0xef, 0xf0, 0xf4, 0xf5, 0xff,
    ];
    const samples: number[][] = [[]];
    for (const a of edges) {
      samples.push([a]);
      for (const b of edges) {
        samples.push([a, b]);
        for (const c of edges) {
          samples.push([a, b, c]);
          for (const d of edges) samples.push([a, b, c, d]);
        }
      }
    }
    const different = samples.filter((sample) => {
      const bytes = new Uint8Array(sample);
      return decodeUtf8(bytes) !== reference(bytes);
    });
    expect(different).toEqual([]);
    const long = 'Deneme paragrafı 1 ığüşöç 😀 '.repeat(2000);
    expect(decodeUtf8(bytesOf(long))).toBe(long);
  });

  it('decodeBase64 reads only the canonical form', () => {
    for (const length of [1, 2, 3, 32, 64]) {
      const bytes = Uint8Array.from({ length }, (_, i) => (i * 37 + 201) & 0xff);
      const text = Buffer.from(bytes).toString('base64');
      expect(decodeBase64(text, length)).toEqual(bytes);
      expect(decodeBase64(text, length + 1)).toBeNull();
    }
    expect(decodeBase64('AB==', 1)).toBeNull();
    expect(decodeBase64('A===', 1)).toBeNull();
  });

  it('compares times as points in time', () => {
    expect(compareUtc('2026-12-31T23:59:60Z', '2027-01-01T00:00:00Z')).toBe(0);
    expect(compareUtc('2026-12-01T00:00:00.10Z', '2026-12-01T00:00:00.1Z')).toBe(0);
    expect(compareUtc('2026-12-01T00:00:00.09Z', '2026-12-01T00:00:00.1Z')).toBeLessThan(0);
    expect(parseUtc('0000-01-01T00:00:00Z')).toBeNull();
    expect(() => compareUtc('x', '2026-12-01T00:00:00Z')).toThrow('Zaman bicimi');
  });
});
