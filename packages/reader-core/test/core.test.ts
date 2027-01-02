// The real core pack, read only. It is not in git: without it (or with the synthetic one of CI) these tests are skipped.
// Failures name anchors and counts, never the text.
import type { DatabaseSync } from 'node:sqlite';
import { ayahAt } from '@mutalaa/anchors';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildPageBlocks,
  drawnText,
  lineOf,
  lineStart,
  listMeals,
  loadAyahs,
  loadMarkers,
  loadMarkersOfKind,
  loadMeals,
  loadPageMap,
  loadSourceCredit,
  mapLines,
  offsetRatio,
  pageOfAyah,
  pageRange,
  pageParagraphs,
  placeAtTop,
  positionFromRatio,
  resolveAnchor,
  topOfPlace,
  type PageRange,
  type ParagraphBox,
  type SegmentedAyah,
  type SqlExecutor,
} from '../src/index.js';
import { executorOf, hasRealCore, openRealCore } from './support/db.js';

const ALL = { first: 1, last: 6236 };
const SECDE = '\u06E9';

describe.skipIf(!hasRealCore)('core.db', () => {
  let db: DatabaseSync;
  let sql: SqlExecutor;
  let ayahs: SegmentedAyah[];
  let pages: readonly PageRange[];

  beforeAll(async () => {
    db = openRealCore();
    sql = executorOf(db);
    ayahs = await loadAyahs(sql, ALL);
    const map = await loadPageMap(sql);
    pages = map.state === 'hazir' ? map.pages : [];
    expect(map.state).toBe('hazir');
  }, 60_000);
  afterAll(() => db.close());

  it('all 6,236 ayahs are cut without a loss, and all 77,429 words have their text', () => {
    const texts = db.prepare("SELECT anchor, text FROM unit WHERE kind = 'ayet'").all() as Array<{
      anchor: string;
      text: string;
    }>;
    const textOf = new Map(texts.map(({ anchor, text }) => [anchor, text]));
    const words = db.prepare('SELECT anchor, text_uthmani FROM quran_word').all() as Array<{
      anchor: string;
      text_uthmani: string;
    }>;
    const wordOf = new Map(words.map(({ anchor, text_uthmani }) => [anchor, text_uthmani]));
    expect([ayahs.length, textOf.size, wordOf.size]).toEqual([6236, 6236, 77_429]);

    const bad: string[] = [];
    let count = 0;
    for (const { address, pieces } of ayahs) {
      if (pieces.map(({ text }) => text).join('') !== textOf.get(address.anchor)) {
        bad.push(address.anchor);
      }
      for (const piece of pieces) {
        if (/^\p{M}/u.test(piece.text)) bad.push(`${address.anchor}@${piece.start}`);
        if (piece.kind !== 'kelime') continue;
        count++;
        if (piece.text !== wordOf.get(piece.anchor)) bad.push(piece.anchor);
      }
    }
    expect(bad).toEqual([]);
    expect(count).toBe(77_429);
  });

  it('112 surahs start with a besmele, 1 and 9 do not', () => {
    const found = ayahs.filter(({ besmele }) => besmele !== null);
    const expected = Array.from({ length: 114 }, (_, i) => i + 1).filter((n) => n !== 1 && n !== 9);
    expect(found.map(({ address }) => address.anchor)).toEqual(expected.map((n) => `q:${n}:1`));
    expect(expected).toHaveLength(112);
    const bad = found.filter(({ besmele, body, canonical }) => {
      const rest = body.map(({ text }) => text).join('');
      return (
        besmele?.text.split(' ').length !== 4 ||
        body[0]?.kind !== 'kelime' ||
        `${besmele.text} ${rest}` !== canonical.text
      );
    });
    expect(bad.map(({ address }) => address.anchor)).toEqual([]);
  });

  it('the 15 prostration signs are in the ayahs of quran_marker, once each', async () => {
    const signs = ayahs.flatMap(({ address, body }) =>
      body.flatMap((piece) =>
        Array.from(piece.text)
          .filter((ch) => ch === SECDE)
          .map(() => ({ anchor: address.anchor, last: piece === body.at(-1), kind: piece.kind })),
      ),
    );
    const markers = await loadMarkersOfKind(sql, 'secde');
    expect(signs.map(({ anchor }) => anchor).toSorted()).toEqual(
      markers.map(({ anchor }) => anchor).toSorted(),
    );
    expect(new Set(markers.map(({ anchor }) => anchor)).size).toBe(15);
    expect(signs.every(({ last, kind }) => last && kind === 'ara')).toBe(true);
    const inText = await loadMarkers(sql, ALL);
    expect(inText.filter(({ kind }) => kind === 'secde')).toHaveLength(15);
    expect(inText.filter(({ kind }) => kind === 'cuz')).toHaveLength(30);
  });

  it('every word is on exactly one of the 604 pages', () => {
    expect(pages).toHaveLength(604);
    const wordsOf = new Map(
      ayahs.map(({ address, pieces }) => [
        address.index,
        pieces.filter(({ kind }) => kind === 'kelime').length,
      ]),
    );
    let words = 0;
    const seen = new Set<number>();
    for (const { page, first, last } of pages) {
      for (let index = first; index <= last; index++) {
        if (seen.has(index) || pageOfAyah(pages, index) !== page) expect.fail(`${page}: ${index}`);
        seen.add(index);
        words += wordsOf.get(index) ?? 0;
      }
    }
    expect([seen.size, words]).toEqual([6236, 77_429]);
  });

  it('the page models of all 604 pages hold every text, in order', async () => {
    const rows = db
      .prepare("SELECT anchor, text FROM unit WHERE kind = 'ayet' ORDER BY ayah_first")
      .all() as Array<{ anchor: string; text: string }>;

    // The text of every ayah as the models hold it, in the order in which they hold it.
    const texts: Array<{ anchor: string; text: string }> = [];
    const add = (anchor: string, text: string) => {
      const last = texts.at(-1);
      if (last?.anchor === anchor) last.text += text;
      else texts.push({ anchor, text });
    };
    const counts = { 'sure-basi': 0, besmele: 0, cuz: 0, secde: 0, akis: 0, ends: 0 };
    // What is drawn differs from the model only by the spaces that keep a pause or prostration sign with its word.
    let held = 0;
    let otherwise = 0;
    let loose = 0;

    for (const { first, last } of pages) {
      const range = { first, last };
      const blocks = buildPageBlocks(await loadAyahs(sql, range), await loadMarkers(sql, range));
      for (const block of blocks) {
        counts[block.kind]++;
        if (block.kind === 'besmele') {
          add(block.text.ayah, block.text.text + block.space.text);
        } else if (block.kind === 'akis') {
          for (const part of block.parts) {
            if (part.kind === 'metin') add(part.ayah, part.text);
            else if (part.role === 'ayet-sonu') counts.ends++;
            const drawn = drawnText(part);
            if (/ [\u06D6-\u06DC\u06E9]/.test(drawn)) loose++;
            if (drawn.length !== part.text.length) otherwise++;
            for (let i = 0; i < drawn.length; i++) {
              if (drawn[i] === part.text[i]) continue;
              if (drawn[i] === '\u00A0' && part.text[i] === ' ') held++;
              else otherwise++;
            }
          }
        }
      }
    }

    // Anchors and counts only: a failure must not print the text.
    expect(texts.length).toBe(rows.length);
    const bad = rows.filter(
      ({ anchor, text }, i) => texts[i]?.anchor !== anchor || texts[i]?.text !== text,
    );
    expect(bad.map(({ anchor }) => anchor)).toEqual([]);
    // 4364 pause signs and the 15 prostration signs.
    expect({ held, otherwise, loose }).toEqual({ held: 4379, otherwise: 0, loose: 0 });
    expect(counts).toMatchObject({
      'sure-basi': 114,
      besmele: 112,
      cuz: 30,
      secde: 15,
      ends: 6236,
    });
  });

  it('every line of made-up line breaks on all 604 pages is traced to its characters', async () => {
    // A space stays at the end of its line, as the platforms report it.
    const breakInto = (text: string, words: number): string[] => {
      const tokens = text.match(/[^ ]* |[^ ]+$/g) ?? [];
      const lines: string[] = [];
      for (let i = 0; i < tokens.length; i += words)
        lines.push(tokens.slice(i, i + words).join(''));
      return lines;
    };
    const textOf = new Map(ayahs.map(({ address, canonical }) => [address.anchor, canonical.text]));
    const codePoints = new Map(
      [...textOf].map(([anchor, value]) => [anchor, Array.from(value)] as const),
    );

    // Anchors and line numbers only: a failure must not print the text.
    const bad: string[] = [];
    let lines = 0;
    for (const { first, last } of pages) {
      const range = { first, last };
      const blocks = buildPageBlocks(await loadAyahs(sql, range), await loadMarkers(sql, range));
      const paragraphs = pageParagraphs(blocks);
      // Two widths: the same character has to be found again in the other one.
      for (const [words, other] of [
        [3, 7],
        [7, 3],
      ] as const) {
        const boxes = (size: number) => {
          let y = 10;
          return new Map<string, ParagraphBox>(
            paragraphs.map(({ key, parts }) => {
              const boxed = breakInto(parts.map(drawnText).join(''), size).map((value, i) => ({
                text: value,
                y: i * 100,
                height: 100,
              }));
              const box = { y, height: boxed.length * 100, lines: boxed };
              y += box.height + 20;
              return [key, box];
            }),
          );
        };
        const here = boxes(words);
        const there = boxes(other);
        for (const { key, parts } of paragraphs) {
          const box = here.get(key)!;
          const map = mapLines(
            parts,
            box.lines!.map((line) => line.text),
          );
          if (map === null) {
            bad.push(`${key} null`);
            continue;
          }
          for (const [index, line] of box.lines!.entries()) {
            lines++;
            const start = lineStart(map, index);
            if (start === null) continue;
            const { ayah, offset } = start;
            const chars = codePoints.get(ayah)!;
            // The line holds the canonical characters from that offset on.
            const drawn = map[index]!.filter((each) => each.ayah === ayah).at(-1)!;
            if (!line.text.startsWith(chars.slice(offset, drawn.end).join('').slice(0, 1))) {
              bad.push(`${key}#${index} char`);
            }
            if (lineOf(map, ayah, offset) !== index) bad.push(`${key}#${index} line`);
            const ratio = offsetRatio(offset, chars.length);
            if (positionFromRatio(ratio, chars.length) !== offset)
              bad.push(`${key}#${index} ratio`);

            const place = placeAtTop(paragraphs, (each) => here.get(each), box.y + line.y);
            const top = box.y + line.y;
            const firstLine = key === paragraphs[0]!.key && index === 0;
            if (!firstLine && (place?.anchor !== ayah || place.ratio !== ratio)) {
              bad.push(`${key}#${index} place ${top}`);
              continue;
            }
            // In the other width the line that is scrolled to holds the same character.
            const moved = topOfPlace(paragraphs, (each) => there.get(each), {
              anchor: ayah,
              ratio,
              view: 'mushaf-c',
            });
            const target = there.get(key)!;
            const at =
              moved === 0 ? 0 : target.lines!.findIndex((each) => target.y + each.y === moved);
            const ranges = mapLines(
              parts,
              target.lines!.map((each) => each.text),
            )?.[at];
            if (!ranges?.some((r) => r.ayah === ayah && r.start <= offset && offset < r.end)) {
              bad.push(`${key}#${index} other ${moved}`);
            }
          }
        }
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
    expect(lines).toBeGreaterThan(20_000);
  }, 60_000);

  it('pages 1 and 604', async () => {
    const anchorsOf = async (page: number) => {
      const range = pageRange(pages, page);
      if (range === null) return expect.unreachable();
      return (await loadAyahs(sql, range)).map(({ address }) => address.anchor);
    };
    expect(await anchorsOf(1)).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => `q:1:${n}`));
    const last = await anchorsOf(604);
    expect([last[0], last.at(-1), last.length]).toEqual(['q:112:1', 'q:114:6', 15]);
    expect([pageRange(pages, 0), pageRange(pages, 605)]).toEqual([null, null]);
  });

  it.each([
    ['elmalili', 19],
    ['elmalili-sade', 0],
  ])('meal:%s has %i merged paragraphs', async (meal, merged) => {
    const results = await loadMeals(sql, meal, ALL);
    const count = (state: string) => results.filter((result) => result.state === state).length;
    expect([count('birlesik'), count('birlesik_devam')]).toEqual([merged, merged]);
    expect(count('normal')).toBe(6236 - 2 * merged);
    const approved = db
      .prepare(`SELECT COUNT(*) AS n FROM unit WHERE anchor GLOB ? AND approved = 1`)
      .get(`meal:${meal}:*`) as { n: number };
    expect(results.filter((result) => 'approved' in result && result.approved)).toHaveLength(
      approved.n,
    );
  });

  it('20:87 and 20:88: one paragraph on page 317, a link on page 318', async () => {
    const [left, right] = [pageRange(pages, 317), pageRange(pages, 318)];
    if (left === null || right === null) return expect.unreachable();
    expect([ayahAt(left.last), ayahAt(right.first)]).toEqual([
      { sure: 20, ayet: 87 },
      { sure: 20, ayet: 88 },
    ]);
    const carrier = (await loadMeals(sql, 'elmalili', left)).at(-1);
    const link = (await loadMeals(sql, 'elmalili', right))[0];
    expect(carrier).toMatchObject({ state: 'birlesik', range: 'q:20:87-88' });
    expect(link).toMatchObject({ state: 'birlesik_devam', carrier: { ayah: 'q:20:87' } });
    expect(link !== undefined && 'text' in link).toBe(false);
    for (const range of [left, right]) {
      const states = (await loadMeals(sql, 'elmalili-sade', range)).map(({ state }) => state);
      expect(new Set(states)).toEqual(new Set(['normal']));
    }
  });

  it('lists the translations and gives the Tanzil credit with its notice', async () => {
    expect((await listMeals(sql)).toSorted()).toEqual(['elmalili', 'elmalili-sade']);
    const credit = await loadSourceCredit(sql, 'tanzil-uthmani');
    expect(credit?.source_url).toBe('https://tanzil.net/');
    expect(credit?.required_credit).not.toBe('');
    expect(credit?.notice_text?.length).toBeGreaterThan(500);
  });

  it('resolves anchors with the schema version of the file', async () => {
    const { user_version: schemaVersion } = db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    const locate = () => ({ state: 'acik', schema: 'main', schemaVersion }) as const;
    const resolve = (anchor: string) => resolveAnchor({ sql, locate }, anchor);
    expect(await resolve('q:2:255:3-7')).toMatchObject({ state: 'etkin', anchor: 'q:2:255:3-7' });
    expect(await resolve('q:114:6:4')).toMatchObject({ anchor: 'q:114:6', rangeLost: true });
    expect(await resolve('meal:elmalili:20:88')).toMatchObject({ state: 'etkin' });
    expect(await resolve('meal:yok:20:88')).toMatchObject({ state: 'bulunamadi' });
  });
});
