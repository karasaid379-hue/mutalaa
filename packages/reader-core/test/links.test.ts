import type { DatabaseSync } from 'node:sqlite';
import { ayahIndex } from '@mutalaa/anchors';
import { normalizeAr, normalizeTr, stemTr } from '@mutalaa/search';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  linkSections,
  loadLinks,
  loadRowTexts,
  mergeLinks,
  snippetOf,
  type LinkCandidate,
  type LinkData,
  type LinkQuery,
  type LinkResult,
  type LinkSources,
} from '../src/index.js';
import {
  addAyah,
  addUnit,
  addXref,
  attachPack,
  emptyCore,
  executorOf,
  indexUnit,
} from './support/db.js';

// Every text here is synthetic: letters in alphabet order and "Deneme" sentences.
const AYAHS: Record<string, [number, number, string[]]> = {
  'q:2:153': [2, 153, ['ابت', 'ثجح', 'خدذ']],
  'q:2:255': [2, 255, ['ابت', 'رزس', 'شصض', 'طظع']],
  'q:3:2': [3, 2, ['ثجح', 'ابت', 'رزس']],
};
const MEALS: Record<string, [number, number, string]> = {
  'meal:elmalili:2:153': [2, 153, 'Hiçbiri değil'],
  'meal:elmalili:2:255': [2, 255, 'Deneme kelime öbek'],
  'meal:elmalili:3:2': [3, 2, 'Başka deneme kelime'],
};

let db: DatabaseSync;
let sources: LinkSources;
const log: string[] = [];

beforeAll(() => {
  db = emptyCore();
  attachPack(db, 'kelime-kok', 'kk');

  for (const [anchor, [sure, ayet, words]] of Object.entries(AYAHS)) {
    addAyah(db, anchor, ayahIndex(sure, ayet), words);
    indexUnit(db, anchor, { ar_norm: normalizeAr(words.join(' ')) });
  }
  for (const [anchor, [sure, ayet, text]] of Object.entries(MEALS)) {
    const index = ayahIndex(sure, ayet);
    addUnit(db, { anchor, kind: 'meal', text, ayah: [index, index] });
    indexUnit(db, anchor, {
      tr_wide: normalizeTr(text, 'genis'),
      tr_stem: normalizeTr(text, 'dar').split(' ').map(stemTr).join(' '),
    });
  }

  const root = db.prepare('INSERT INTO kk.root VALUES (?, ?, ?, ?, NULL, NULL)');
  root.run(1, 'ا ب ت', 3, 3);
  root.run(2, 'ر ز س', 2, 2);
  const lemma = db.prepare("INSERT INTO kk.lemma VALUES (?, ?, ?, ?, ?, ?, NULL, 0, 'qac')");
  lemma.run(10, 'ar', 'ابت', 'ابت', 1, 2);
  lemma.run(11, 'ar', 'أبت', 'ابت', 1, 1);
  lemma.run(20, 'ar', 'رزس', 'رزس', 2, 2);
  lemma.run(30, 'tr', 'öbek', 'obek', 1, 1);
  const morph = db.prepare('INSERT INTO kk.word_morph VALUES (?, ?, ?, NULL, NULL)');
  morph.run('q:2:255:1', 1, 10);
  morph.run('q:2:255:2', 2, 20);
  morph.run('q:2:153:1', 1, 11);
  morph.run('q:3:2:2', 1, 10);
  morph.run('q:3:2:3', 2, 20);
  db.prepare('INSERT INTO kk.tr_form VALUES (?, ?, 30, 1)').run('obek', 'öbek');
  db.prepare('INSERT INTO kk.tr_root_index VALUES (?, 7, 13, 2, 40, 0)').run('meal:elmalili:2:255');

  addXref(db, 'main', { src: 'q:2:153', dst: 'q:2:255', type: 'benzer_ayet', score: 0.95 });
  addXref(db, 'main', {
    src: 'q:2:255',
    dst: 'q:3:2',
    type: 'benzer_ayet',
    score: 0.6,
    folded: true,
    evidence: { subtype: 'alim' },
  });
  addXref(db, 'kk', {
    src: 'q:2:255',
    dst: 'q:3:2',
    type: 'kok',
    score: 1,
    evidence: { shared: [{ root: 1, idf: 0.9, src_word: 'q:2:255:1', dst_word: 'q:3:2:2' }] },
  });
  addXref(db, 'kk', {
    src: 'q:2:255',
    dst: 'q:3:2',
    type: 'lemma',
    score: 0.52,
    folded: true,
    evidence: { shared: [{ lemma: 10, idf: 0.9, src_word: 'q:2:255:1', dst_word: 'q:3:2:2' }] },
  });
  addXref(db, 'main', {
    src: 'rn:deneme:b-1:p1',
    dst: 'q:2:255',
    dstSpan: [3, 5],
    type: 'atif',
    score: 1,
  });

  sources = { sql: executorOf(db, log), xref: ['main', 'kk'], words: 'kk', meal: 'elmalili' };
});

const load = (query: LinkQuery, from: LinkSources = sources): Promise<LinkData> =>
  loadLinks(from, query);
const ayah = (sure: number, ayet: number, first?: number, last: number | undefined = first) => ({
  sure,
  ayet,
  words: first === undefined ? null : { first, last: last as number },
});
const row = (data: LinkData, key: string): LinkResult => {
  const found = data.results.find((result) => result.key === key);
  if (found === undefined) throw new Error(`no row ${key}: ${data.results.map((r) => r.key)}`);
  return found;
};
const types = (result: LinkResult) => result.reasons.map((reason) => reason.type);
const keys = (data: LinkData, group: string) =>
  linkSections(data.results)
    .filter((section) => section.group === group)
    .flatMap((section) => [...section.open, ...section.folded])
    .map((result) => result.key);

describe('a word of the Quran', () => {
  it('takes roots and lemmas from word_morph and the other types from xref_idx', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255, 1)] });

    // The kok and lemma rows of xref_idx are not read for a word: 3:2 is tied by the lemma of word_morph.
    expect(types(row(data, 'q:3:2'))).toEqual(['lemma', 'benzer_ayet']);
    expect(row(data, 'q:3:2')).toMatchObject({ open: 'q:3:2:2', cls: 'sozluk', folded: false });
    expect(types(row(data, 'q:2:153'))).toEqual(['kok', 'benzer_ayet']);
    expect(row(data, 'q:2:153').open).toBe('q:2:153:1');
    // A shared lemma comes before a shared root.
    expect(keys(data, 'kuran')).toEqual(['q:3:2', 'q:2:153']);
    expect(data.results.some((result) => result.key === 'q:2:255')).toBe(false);
    expect(data.roots.get(1)).toBe('ا ب ت');
    expect(data.lemmas.get(10)).toBe('ابت');
  });

  it('lists the translation of the ayah', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255, 1)] });
    expect(keys(data, 'meal')).toEqual(['meal:elmalili:2:255']);
    expect(row(data, 'meal:elmalili:2:255')).toMatchObject({ cls: 'kesin' });
  });

  it('takes a row with a word span only when the span overlaps the selection', async () => {
    const outside = await load({ kind: 'kuran', parts: [ayah(2, 255, 2)] });
    expect(outside.results.some((r) => r.key === 'rn:deneme:b-1:p1')).toBe(false);
    const inside = await load({ kind: 'kuran', parts: [ayah(2, 255, 4)] });
    expect(row(inside, 'rn:deneme:b-1:p1')).toMatchObject({ group: 'risale', cls: 'aday' });
  });
});

describe('a whole ayah', () => {
  it('takes every type from xref_idx, both ways, and does not repeat the root of a lemma', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255)] });

    expect(types(row(data, 'q:3:2'))).toEqual(['lemma', 'benzer_ayet']);
    expect(row(data, 'q:3:2').open).toBe('q:3:2:2');
    // 2:153 points at 2:255: the row is read from its other end.
    expect(row(data, 'q:2:153')).toMatchObject({ cls: 'yuksek', open: 'q:2:153', folded: false });
    expect(row(data, 'rn:deneme:b-1:p1')).toMatchObject({ cls: 'aday' });
  });

  it('folds a row only when every reason of it is folded', async () => {
    const data = await load(
      { kind: 'kuran', parts: [ayah(2, 255)] },
      { ...sources, xref: ['main'] },
    );
    expect(row(data, 'q:3:2')).toMatchObject({ cls: 'dusuk', folded: true });
    expect(linkSections(data.results).find((s) => s.group === 'kuran')?.folded).toHaveLength(1);
  });

  it('does not list the other ayahs of the selection', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 153), ayah(2, 255)] });
    expect(keys(data, 'kuran')).toEqual(['q:3:2']);
  });
});

describe('without the word pack', () => {
  it('shows the links of core and asks the pack for nothing', async () => {
    log.length = 0;
    const data = await load(
      { kind: 'kuran', parts: [ayah(2, 255, 1)] },
      { ...sources, xref: ['main'], words: null },
    );
    expect(keys(data, 'kuran')).toEqual(['q:2:153', 'q:3:2']);
    expect(data.roots.size).toBe(0);
    expect(log.filter((sql) => sql.includes('kk.'))).toEqual([]);
  });
});

describe('a root and a lemma', () => {
  it('lists every other ayah with the root', async () => {
    const data = await load({ kind: 'kok', rootId: 1, from: [ayah(2, 255, 1)] });
    expect(data.results.map((r) => r.key).sort()).toEqual(['q:2:153', 'q:3:2']);
    expect(row(data, 'q:3:2')).toMatchObject({ open: 'q:3:2:2', lemmas: [10], cls: 'sozluk' });
    expect(row(data, 'q:2:153').lemmas).toEqual([11]);
  });

  it('lists only the words of the lemma', async () => {
    const data = await load({ kind: 'lemma', lemmaId: 10, from: [ayah(2, 255, 1)] });
    expect(data.results.map((r) => r.key)).toEqual(['q:3:2']);
  });

  it('is empty without the pack', async () => {
    const data = await load({ kind: 'kok', rootId: 1, from: [] }, { ...sources, words: null });
    expect(data.results).toEqual([]);
  });
});

describe('a phrase of the Quran', () => {
  it('is looked up in the other ayahs', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255, 1, 2)] });
    expect(types(row(data, 'q:3:2'))).toContain('ifade');
    expect(row(data, 'q:3:2').reasons.find((r) => r.type === 'ifade')).toBeDefined();
    expect(data.results.find((r) => r.key === 'q:2:153')?.reasons.map((r) => r.type)).not.toContain(
      'ifade',
    );
  });
});

describe('words of a translation', () => {
  const span = (start: number, end: number, text: string) => ({
    kind: 'meal' as const,
    parts: [{ anchor: 'meal:elmalili:2:255', sure: 2, ayet: 255, start, end, text }],
  });

  it('uses the root of the index of the paragraph and lists the same word', async () => {
    const data = await load(span(7, 13, 'kelime'));
    expect(row(data, 'q:3:2')).toMatchObject({ open: 'q:3:2:3' });
    expect(row(data, 'q:2:255').reasons.map((r) => r.type)).toContain('yapisal');
    expect(keys(data, 'meal')).toEqual(['meal:elmalili:3:2']);
  });

  it('finds the root from the form of a word that the index does not have', async () => {
    const data = await load(span(14, 18, 'öbek'));
    expect(data.results.map((r) => r.key).sort()).toEqual(['q:2:153', 'q:2:255', 'q:3:2']);
  });

  it('looks a phrase up as a phrase', async () => {
    const data = await load(span(0, 13, 'Deneme kelime'));
    expect(keys(data, 'meal')).toEqual(['meal:elmalili:3:2']);
  });
});

describe('the texts of rows', () => {
  it('gives the canonical text with the word that was found', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255, 1)] });
    const texts = await loadRowTexts(sources.sql, data.results);
    expect(texts.get('q:3:2')).toEqual({
      text: 'ثجح ابت رزس',
      marks: [{ start: 4, end: 7 }],
      approved: true,
    });
  });

  it('marks the words that were looked up in a row of the same words', async () => {
    const data = await load({
      kind: 'meal',
      parts: [
        {
          anchor: 'meal:elmalili:2:255',
          sure: 2,
          ayet: 255,
          start: 0,
          end: 13,
          text: 'Deneme kelime',
        },
      ],
    });
    const texts = await loadRowTexts(sources.sql, data.results, 'Deneme kelime');
    expect(texts.get('meal:elmalili:3:2')?.marks).toEqual([
      { start: 6, end: 12 },
      { start: 13, end: 19 },
    ]);
  });

  it('reads nothing for no rows', async () => {
    log.length = 0;
    expect(await loadRowTexts(sources.sql, [])).toEqual(new Map());
    expect(log).toEqual([]);
  });
});

describe('the plans of the queries', () => {
  // The statements that were really asked: a change of one of them is checked here too.
  it('reads word_morph, xref_idx and the translations through their indexes', async () => {
    log.length = 0;
    await load({ kind: 'kok', rootId: 1, from: [] });
    await load({ kind: 'kuran', parts: [ayah(2, 255, 1, 2), ayah(2, 153)] });
    const asked = [...new Set(log)].filter((sql) => /word_morph|xref_idx|kind = 'meal'/.test(sql));
    expect(asked.length).toBeGreaterThan(3);
    for (const sql of asked) {
      const params = Array.from(sql.matchAll(/\?/g), () => 1);
      const steps = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as Array<{
        detail: string;
      }>;
      expect(`${sql}\n${steps.map((step) => step.detail).join(' | ')}`).not.toContain('SCAN');
    }
  });
});

describe('merging', () => {
  const candidate = (target: string, over: Partial<LinkCandidate> = {}): LinkCandidate => ({
    target,
    reason: { type: 'benzer_ayet', rootId: null, lemmaId: null, subtype: null },
    cls: 'orta',
    score: 0.8,
    folded: false,
    ...over,
  });

  it('makes one row of the words and the ayah, and opens the word of the strongest reason', () => {
    const [result, ...more] = mergeLinks([
      candidate('q:2:255'),
      candidate('q:2:255:4', {
        cls: 'sozluk',
        score: 0.1,
        reason: { type: 'kok', rootId: 1, lemmaId: null, subtype: null },
      }),
      candidate('q:2:255:2', {
        cls: 'sozluk',
        score: 0.1,
        reason: { type: 'kok', rootId: 2, lemmaId: null, subtype: null },
      }),
    ]);
    expect(more).toEqual([]);
    expect(result).toMatchObject({ key: 'q:2:255', open: 'q:2:255:2', cls: 'sozluk', order: 262 });
    // Equal strength: the word that comes first in the text leads.
    expect(result!.reasons.map((r) => r.rootId ?? r.type)).toEqual([2, 1, 'benzer_ayet']);
  });

  it('counts the same reason once', () => {
    const [result] = mergeLinks([candidate('q:2:255'), candidate('q:2:255', { score: 0.7 })]);
    expect(result!.reasons).toHaveLength(1);
  });

  it('leaves out topics and unreadable anchors', () => {
    expect(mergeLinks([candidate('konu:deneme'), candidate('q:2:999'), candidate('?')])).toEqual(
      [],
    );
  });

  it('puts the groups in their order and can sort by the text', () => {
    const results = mergeLinks([
      candidate('rn:deneme:b-1:p1'),
      candidate('meal:elmalili:1:1'),
      candidate('q:3:2', { cls: 'kesin' }),
      candidate('q:2:255'),
      candidate('h:deneme:5'),
    ]);
    expect(linkSections(results).map((s) => s.group)).toEqual(['kuran', 'meal', 'hadis', 'risale']);
    expect(linkSections(results)[0]!.open.map((r) => r.key)).toEqual(['q:3:2', 'q:2:255']);
    expect(linkSections(results, 'metin')[0]!.open.map((r) => r.key)).toEqual(['q:2:255', 'q:3:2']);
  });
});

describe('the translations of the panel', () => {
  const sade = { anchor: 'meal:elmalili-sade:2:255', ayet: 255, text: 'Deneme kelime sade' };

  beforeAll(() => {
    const index = ayahIndex(2, 255);
    addUnit(db, {
      anchor: sade.anchor,
      kind: 'meal',
      text: sade.text,
      ayah: [index, index],
      approved: false,
    });
    indexUnit(db, sade.anchor, { tr_wide: normalizeTr(sade.text, 'genis') });
  });

  const meals = async (meal: string | null) =>
    keys(await load({ kind: 'kuran', parts: [ayah(2, 255)] }, { ...sources, meal }), 'meal');

  it('lists the rows of the shown translation only', async () => {
    expect(await meals('elmalili')).toEqual(['meal:elmalili:2:255']);
    expect(await meals('elmalili-sade')).toEqual([sade.anchor]);
    expect(await meals(null)).toEqual([]);
  });

  it('does not find a phrase in another translation', async () => {
    const part = { anchor: sade.anchor, sure: 2, ayet: 255, start: 0, end: 13 };
    const data = await load(
      { kind: 'meal', parts: [{ ...part, text: 'Deneme kelime' }] },
      { ...sources, meal: 'elmalili-sade' },
    );
    expect(keys(data, 'meal')).toEqual([]);
  });

  it('says that a unit is not approved', async () => {
    const data = await load(
      { kind: 'kuran', parts: [ayah(2, 255)] },
      {
        ...sources,
        meal: 'elmalili-sade',
      },
    );
    const texts = await loadRowTexts(sources.sql, data.results);
    expect(texts.get(sade.anchor)).toMatchObject({ approved: false });
  });
});

describe('the unnumbered besmele in the text of a first ayah', () => {
  // Four made-up words stand for the besmele; the phrase 'ابت رزس' is in them, and in one of the two ayahs itself.
  beforeAll(() => {
    for (const [anchor, sure, words, besmele] of [
      ['q:4:1', 4, ['طظع'], 'ابت رزس شصض طظع '],
      ['q:5:1', 5, ['ابت', 'رزس'], 'ثجح خدذ شصض طظع '],
    ] as const) {
      addAyah(db, anchor, ayahIndex(sure, 1), words, besmele);
      indexUnit(db, anchor, { ar_norm: normalizeAr(besmele + words.join(' ')) });
    }
  });

  it('does not make an ayah a match of the same words', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255, 1, 2)] });
    const found = data.results.map((r) => r.key);
    expect(found).toContain('q:5:1');
    expect(found).not.toContain('q:4:1');
  });

  it('is not marked as the same words', async () => {
    const data = await load({ kind: 'kuran', parts: [ayah(2, 255, 1, 2)] });
    const rows = data.results.filter((r) => r.key === 'q:5:1');
    const texts = await loadRowTexts(sources.sql, rows, 'ثجح ابت رزس');
    // 'ثجح' stands in the besmele only, at 0; the words of the ayah start at 16.
    expect(texts.get('q:5:1')?.marks).toEqual([
      { start: 16, end: 19 },
      { start: 20, end: 23 },
    ]);
  });
});

describe('the piece of text of a row', () => {
  const text = 'Deneme '.repeat(30) + 'hedef ' + 'sonrası '.repeat(30);
  const at = text.indexOf('hedef');

  it('is cut between words around the mark', () => {
    const snippet = snippetOf(text, [{ start: at, end: at + 5 }]);
    const mark = snippet.marks[0]!;
    expect(snippet.text.slice(mark.start, mark.end)).toBe('hedef');
    expect(snippet).toMatchObject({ before: true, after: true });
    expect(snippet.text.startsWith('Deneme')).toBe(true);
    expect(Array.from(snippet.text).length).toBeLessThanOrEqual(120);
  });

  it('does not begin with a sign of the words before it', () => {
    const cut = `${'a'.repeat(10)} \u06D6 ${'b'.repeat(37)} deneme`;
    const start = cut.indexOf('deneme');
    expect(snippetOf(cut, [{ start, end: start + 6 }], 50)).toMatchObject({
      text: `${'b'.repeat(37)} deneme`,
      marks: [{ start: 38, end: 44 }],
      before: true,
    });
  });

  it('keeps a short text whole', () => {
    expect(snippetOf('Deneme', [])).toEqual({
      text: 'Deneme',
      marks: [],
      before: false,
      after: false,
    });
  });
});
