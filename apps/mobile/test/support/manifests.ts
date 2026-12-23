// Signed manifests for the tests. The key pair is made here with node:crypto, so the signature comes from another
// implementation than the one under test; no private key is stored.
import canonicalize from 'canonicalize';
import { generateKeyPairSync, sign } from 'node:crypto';

const pair = generateKeyPairSync('ed25519');
export const TEST_KEY = {
  kid: 'test-anahtar-1',
  public_key: Buffer.from(pair.publicKey.export({ format: 'jwk' }).x!, 'base64url').toString(
    'base64',
  ),
};

export type Json = Record<string, unknown>;

export function unsignedManifest(changes: Json = {}): Json {
  return {
    manifest_version: 1,
    flavor: 'dev',
    release: '2026.12.1',
    generated_at: '2026-12-01T09:00:00Z',
    packs: [
      {
        pack_id: 'core',
        version: '2026.12.1',
        sha256: 'ab'.repeat(32),
        size_bytes: 10,
        min_app_version: '1.0.0',
        depends_on: [],
        url: 'https://ornek.invalid/packs/dev/core/2026.12.1/core-2026.12.1.db',
      },
    ],
    ...changes,
  };
}

export function signManifest(body: Json, kid = TEST_KEY.kid): Json {
  const value = sign(null, Buffer.from(canonicalize(body)!, 'utf8'), pair.privateKey);
  return { ...body, signature: { alg: 'ed25519', kid, value: value.toString('base64') } };
}

export const bytesOf = (value: unknown): Uint8Array =>
  new Uint8Array(Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8'));
