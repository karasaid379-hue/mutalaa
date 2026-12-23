// The eight ways a token file can be broken that schema.json (draft 2020-12) stops, each on its own (A22.2).
import { describe, expect, it } from 'vitest';
import { TokenError, validateSchema } from '../src/generate';
import { loadSchema, loadTokens } from './load';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function problemsOf(change: (tokens: Loose) => void): string {
  const tokens = loadTokens() as unknown as Loose;
  change(tokens);
  try {
    validateSchema(tokens, loadSchema());
  } catch (error) {
    if (error instanceof TokenError) return error.problems.join('\n');
    throw error;
  }
  return '';
}

describe('schema.json', () => {
  it('declares draft 2020-12 and accepts the real tokens', () => {
    expect((loadSchema() as { $schema: string }).$schema).toBe(
      'https://json-schema.org/draft/2020-12/schema',
    );
    expect(problemsOf(() => {})).toBe('');
  });

  it.each([
    ['a required token is missing', (t: Loose) => delete t.renk.metin, /required property 'metin'/],
    [
      'an unknown token',
      (t: Loose) => (t.renk['yeni-renk'] = { kagit: '#000000', ahar: '#000000', gece: '#000000' }),
      /additional propert.*yeni-renk/,
    ],
    ['a wrong colour format', (t: Loose) => (t.renk.metin.kagit = 'siyah'), /\/renk\/metin/],
    ['a negative font size', (t: Loose) => (t.yazi.govde.boyut = -17), /\/yazi\/govde/],
    ['an invalid motion duration', (t: Loose) => (t.hareket.orta = -200), /\/hareket\/orta/],
    ['an unsupported theme', (t: Loose) => (t.renk.metin.mavi = '#000000'), /mavi/],
    ['an undefined font family', (t: Loose) => (t.yazi.govde.aile = 'comic'), /\/yazi\/govde/],
    ['a wrong contrast threshold', (t: Loose) => (t.kontrast[0].enAz = 2), /\/kontrast\/0\/enAz/],
  ])('rejects %s', (_, change, expected) => {
    expect(problemsOf(change)).toMatch(expected);
  });
});
