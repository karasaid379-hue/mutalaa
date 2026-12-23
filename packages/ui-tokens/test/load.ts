// The real token and schema files, read for every test as a fresh copy that the test may break.
import { readFileSync } from 'node:fs';
import type { Tokens } from '../src/generate';

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8'));

export const loadTokens = (): Tokens => read('tokens.json') as Tokens;
export const loadSchema = (): object => read('schema.json') as object;
