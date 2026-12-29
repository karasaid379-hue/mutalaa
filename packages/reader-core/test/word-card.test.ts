import type { DatabaseSync } from 'node:sqlite';
import { beforeAll, describe, expect, it, test } from 'vitest';
import { loadWordInfo, type CardFlavor, type SqlExecutor } from '../src/index.js';
import { attachPack, emptyCore, executorOf } from './support/db.js';

// Synthetic words: letters in alphabet order.
let db: DatabaseSync;
let sql: SqlExecutor;

beforeAll(() => {
  db = emptyCore();
  attachPack(db, 'kelime-kok', 'kk');
  db.prepare("INSERT INTO kk.root VALUES (1, 'ا ب ت', 12, 9, NULL, NULL)").run();
  const lemma = db.prepare("INSERT INTO kk.lemma VALUES (?, 'ar', ?, ?, 1, 3, NULL, 0, 'qac')");
  for (const id of [10, 11, 12]) lemma.run(id, 'ابت', 'ابت');
  const gloss = db.prepare("INSERT INTO kk.lemma_gloss VALUES (?, ?, '[]', NULL, 0, ?, 'qul')");
  gloss.run(10, 'Deneme anlamı', 'onayli');
  gloss.run(11, 'Deneme adayı', 'aday');
  const morph = db.prepare('INSERT INTO kk.word_morph VALUES (?, ?, ?, ?, ?)');
  morph.run('q:2:255:1', 1, 10, 'N', 'M|NOM');
  morph.run('q:2:255:2', 1, 11, 'V', null);
  morph.run('q:2:255:3', 1, 12, 'N', null);
  morph.run('q:2:255:4', null, null, 'P', null);
  sql = executorOf(db);
});

const load = (word: number, flavor: CardFlavor = 'public') =>
  loadWordInfo(sql, 'kk', `q:2:255:${word}`, flavor);

describe('the word card', () => {
  it('shows the root with its count, the lemma and the approved meaning', async () => {
    expect(await load(1)).toEqual({
      root: { id: 1, letters: 'ا ب ت', occurrences: 12 },
      lemma: { id: 10, text: 'ابت' },
      pos: 'N',
      features: 'M|NOM',
      meaning: { state: 'var', text: 'Deneme anlamı', approved: true },
    });
  });

  test.each(['dev', 'internal'] as const)(
    'shows a candidate in %s as unapproved',
    async (flavor) => {
      expect((await load(2, flavor))?.meaning).toEqual({
        state: 'var',
        text: 'Deneme adayı',
        approved: false,
      });
    },
  );

  it('refuses a candidate in public', async () => {
    expect((await load(2))?.meaning).toEqual({ state: 'onay_bekliyor' });
  });

  it('says that the meaning is not approved yet when there is none', async () => {
    expect((await load(3, 'dev'))?.meaning).toEqual({ state: 'onay_bekliyor' });
  });

  it('has no root, lemma or meaning line for a word without them', async () => {
    expect(await load(4)).toMatchObject({ root: null, lemma: null, meaning: null, pos: 'P' });
  });

  it('is null for a word that the pack does not have', async () => {
    expect(await load(9)).toBeNull();
  });

  it('refuses a schema name that is not one', async () => {
    await expect(loadWordInfo(sql, 'kk; DROP TABLE unit', 'q:1:1:1', 'dev')).rejects.toThrow(
      RangeError,
    );
  });
});
