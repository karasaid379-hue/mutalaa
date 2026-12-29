// The queries of the Bağlantılar panel (K-58 item 6; Bağlantı modeli §9). Rows come from xref_idx, from word_morph
// and, for a phrase, from the search table of core. Only anchors come out of the search table: its normalised columns
// never reach a screen.
import { ayahIndex, createOffsetMap, format, tryParse } from '@mutalaa/anchors';
import { buildFtsQuery, normalizeAr, normalizeTr, stemTr } from '@mutalaa/search';
import { checkedSchema } from '../schema.js';
import { opensWithBesmele } from '../segment.js';
import type { SqlExecutor } from '../sql.js';
import { wordRanges } from '../turkish-words.js';
import { anchorsWithWords, rootsOfForm, type TurkishRoot } from './lookup.js';
import {
  mergeLinks,
  type LinkCandidate,
  type LinkClass,
  type LinkResult,
  type LinkType,
} from './model.js';

export interface AyahPart {
  readonly sure: number;
  readonly ayet: number;
  /** Selected words; null for the whole ayah. */
  readonly words: { readonly first: number; readonly last: number } | null;
}

export interface MealSpan {
  /** Unit anchor of the paragraph. */
  readonly anchor: string;
  readonly sure: number;
  readonly ayet: number;
  /** Selected code points of the paragraph, [start, end). */
  readonly start: number;
  readonly end: number;
  /** The selected text. */
  readonly text: string;
}

export type LinkQuery =
  | { readonly kind: 'kuran'; readonly parts: readonly AyahPart[] }
  | { readonly kind: 'meal'; readonly parts: readonly MealSpan[] }
  /** "Kökü incele" and "Bu kelime nerede geçiyor?"; `from` are the ayahs that the word came from. */
  | { readonly kind: 'kok'; readonly rootId: number; readonly from: readonly AyahPart[] }
  | { readonly kind: 'lemma'; readonly lemmaId: number; readonly from: readonly AyahPart[] };

export interface LinkSources {
  readonly sql: SqlExecutor;
  /** Schemas with an xref_idx table; core is 'main'. */
  readonly xref: readonly string[];
  /** Schema of the `kelime-kok` pack; null when it is not on the device. */
  readonly words: string | null;
  /** The translation that the reader shows: only its rows are listed (K-58 item 6). null lists none. */
  readonly meal: string | null;
}

export interface LinkData {
  readonly results: readonly LinkResult[];
  /** Letters of every root that a reason names. */
  readonly roots: ReadonlyMap<number, string>;
  /** Text of every lemma that a reason or a result names. */
  readonly lemmas: ReadonlyMap<number, string>;
}

/** Ayahs of the Quran, for the weight of a root (Bağlantı modeli §6). */
const AYAHS = 6236;

const marks = (count: number): string => Array.from({ length: count }, () => '?').join(', ');
const unitAnchor = ({ sure, ayet }: { sure: number; ayet: number }): string =>
  format({ anchor: { t: 'q', sure, ayet } });

function wordsAnchor(sure: number, ayet: number, first: number, last: number): string {
  const son = last > first ? { son: last } : {};
  return format({ anchor: { t: 'q', sure, ayet, ilk: first, ...son } });
}

/** Weight of a root or a lemma: rare ones say more. */
function idf(count: number): number {
  return count > 0 ? Math.max(0, Math.log(AYAHS / count) / Math.log(AYAHS)) : 0;
}

// --- xref_idx --------------------------------------------------------------------------------------------------------

interface XrefRow {
  readonly src_anchor: string;
  readonly src_start: number | null;
  readonly src_end: number | null;
  readonly dst_anchor: string;
  readonly dst_start: number | null;
  readonly dst_end: number | null;
  readonly type: LinkType;
  readonly score: number;
  readonly confidence: number;
  readonly approved: number;
  readonly folded: number;
  readonly evidence: string;
}

const XREF_COLUMNS =
  'src_anchor, src_start, src_end, dst_anchor, dst_start, dst_end, type, score, confidence, approved, folded, evidence';

interface Shared {
  readonly root?: number;
  readonly lemma?: number;
  readonly idf?: number;
  readonly src_word?: string;
  readonly dst_word?: string;
}

interface Evidence {
  readonly subtype: string | null;
  readonly shared: readonly Shared[];
}

function evidenceOf(json: string): Evidence {
  try {
    const value = JSON.parse(json) as { subtype?: unknown; shared?: unknown } | null;
    return {
      subtype: typeof value?.subtype === 'string' ? value.subtype : null,
      shared: Array.isArray(value?.shared) ? (value.shared as Shared[]) : [],
    };
  } catch {
    return { subtype: null, shared: [] };
  }
}

/** A row of xref_idx seen from the side of the queried unit. */
interface Edge {
  readonly row: XrefRow;
  readonly side: 'src' | 'dst';
  readonly evidence: Evidence;
}

/** Rows that touch the units, from both sides; `wordTypes` false leaves out `kok` and `lemma`. */
async function edgesOf(
  { sql, xref }: LinkSources,
  units: ReadonlyMap<string, AyahPart>,
  wordTypes: boolean,
): Promise<Edge[]> {
  if (units.size === 0) return [];
  const anchors = [...units.keys()];
  const filter = wordTypes ? '' : " AND type NOT IN ('kok', 'lemma')";
  const found = await Promise.all(
    xref.flatMap((schema) =>
      (['src', 'dst'] as const).map(async (side) => {
        const rows = await sql.all<XrefRow>(
          `SELECT ${XREF_COLUMNS} FROM ${checkedSchema(schema)}.xref_idx
            WHERE ${side}_anchor IN (${marks(anchors.length)})${filter} ORDER BY id`,
          anchors,
        );
        return rows.map((row): Edge => ({ row, side, evidence: evidenceOf(row.evidence) }));
      }),
    ),
  );
  return found.flat().filter(({ row, side }) => {
    const words = units.get(side === 'src' ? row.src_anchor : row.dst_anchor)?.words;
    const start = side === 'src' ? row.src_start : row.dst_start;
    const end = side === 'src' ? row.src_end : row.dst_end;
    if (words == null || start === null || end === null) return true;
    return start <= words.last && end > words.first; // [start, end) against [first, last + 1)
  });
}

function classOf({ type, approved, confidence }: XrefRow): LinkClass {
  if (approved === 1) return 'kesin';
  if (type === 'anlamsal') return 'makine';
  if (type === 'atif' || type === 'iktibas' || type === 'ima' || type === 'konu') return 'aday';
  return confidence >= 0.9 ? 'yuksek' : confidence >= 0.7 ? 'orta' : 'dusuk';
}

/** The target of an edge: the word span of the other side when it is an ayah. */
function targetOf({ row, side }: Edge): string {
  const anchor = side === 'src' ? row.dst_anchor : row.src_anchor;
  const start = side === 'src' ? row.dst_start : row.src_start;
  const end = side === 'src' ? row.dst_end : row.src_end;
  const unit = tryParse(anchor)?.anchor;
  if (unit?.t !== 'q' || start === null || end === null || end <= start) return anchor;
  return wordsAnchor(unit.sure, unit.ayet, start, end - 1);
}

function edgeCandidates(
  edge: Edge,
  lemmaRoots: ReadonlyMap<number, number | null>,
): LinkCandidate[] {
  const { row, side, evidence } = edge;
  const cls = classOf(row);
  const folded = row.folded === 1;
  const base = { cls, score: row.score, folded };
  if ((row.type === 'kok' || row.type === 'lemma') && evidence.shared.length > 0) {
    // One reason for each shared root or lemma, the rarest first.
    return [...evidence.shared]
      .sort((a, b) => (b.idf ?? 0) - (a.idf ?? 0))
      .map((shared) => {
        const lemmaId = shared.lemma ?? null;
        const rootId = shared.root ?? (lemmaId === null ? null : (lemmaRoots.get(lemmaId) ?? null));
        const word = side === 'src' ? shared.dst_word : shared.src_word;
        return {
          ...base,
          target: word ?? targetOf(edge),
          reason: { type: row.type, rootId, lemmaId, subtype: null },
          wordLemma: lemmaId,
        };
      });
  }
  const reason = { type: row.type, rootId: null, lemmaId: null, subtype: evidence.subtype };
  return [{ ...base, target: targetOf(edge), reason }];
}

// --- word_morph ------------------------------------------------------------------------------------------------------

interface RootRow {
  readonly id: number;
  readonly letters: string;
  readonly ayah_count: number;
}

interface LemmaRow {
  readonly id: number;
  readonly text: string;
  readonly root_id: number | null;
  readonly occurrences: number;
  readonly etymological_only: number;
}

interface MorphRow {
  readonly anchor: string;
  readonly root_id: number | null;
  readonly lemma_id: number | null;
}

function byId<Row extends { readonly id: number }>(
  sql: SqlExecutor,
  columns: string,
  table: string,
  ids: ReadonlySet<number>,
): Promise<Row[]> {
  if (ids.size === 0) return Promise.resolve([]);
  return sql.all<Row>(`SELECT ${columns} FROM ${table} WHERE id IN (${marks(ids.size)})`, [...ids]);
}

const rootRows = (sql: SqlExecutor, words: string, ids: ReadonlySet<number>): Promise<RootRow[]> =>
  byId<RootRow>(sql, 'id, letters, ayah_count', `${words}.root`, ids);

const lemmaRows = (
  sql: SqlExecutor,
  words: string,
  ids: ReadonlySet<number>,
): Promise<LemmaRow[]> =>
  byId<LemmaRow>(sql, 'id, text, root_id, occurrences, etymological_only', `${words}.lemma`, ids);

interface Sought {
  readonly roots: ReadonlySet<number>;
  readonly lemmas: ReadonlySet<number>;
  /** Roots that are tied to the selected word by etymology only. */
  readonly etymological?: ReadonlySet<number>;
}

/** Every other word with one of the roots or lemmas; `skip` are the ayahs that are not listed. */
async function morphCandidates(
  { sql }: LinkSources,
  words: string,
  { roots, lemmas, etymological }: Sought,
  skip: ReadonlyMap<string, unknown>,
): Promise<LinkCandidate[]> {
  if (roots.size === 0 && lemmas.size === 0) return [];
  const lemmaInfo = new Map((await lemmaRows(sql, words, lemmas)).map((row) => [row.id, row]));
  const rootIds = new Set(roots);
  for (const lemma of lemmaInfo.values()) if (lemma.root_id !== null) rootIds.add(lemma.root_id);
  const rootInfo = new Map((await rootRows(sql, words, rootIds)).map((row) => [row.id, row]));

  const conditions = [
    roots.size > 0 ? `root_id IN (${marks(roots.size)})` : null,
    lemmas.size > 0 ? `lemma_id IN (${marks(lemmas.size)})` : null,
  ].filter((part) => part !== null);
  const found = await sql.all<MorphRow>(
    `SELECT anchor, root_id, lemma_id FROM ${words}.word_morph WHERE ${conditions.join(' OR ')}`,
    [...roots, ...lemmas],
  );

  return found.flatMap((row): LinkCandidate[] => {
    const anchor = tryParse(row.anchor)?.anchor;
    if (anchor?.t !== 'q' || skip.has(unitAnchor(anchor))) return [];
    const lemma = row.lemma_id === null ? undefined : lemmaInfo.get(row.lemma_id);
    const rootId = lemma?.root_id ?? row.root_id;
    const root = rootId === null ? undefined : rootInfo.get(rootId);
    const weight = idf(root?.ayah_count ?? lemma?.occurrences ?? 0);
    const half = rootId !== null && etymological?.has(rootId) ? 0.5 : 1;
    return [
      {
        target: row.anchor,
        reason: {
          type: lemma === undefined ? 'kok' : 'lemma',
          rootId,
          lemmaId: lemma?.id ?? null,
          subtype: null,
        },
        cls: 'sozluk',
        score: weight * (lemma === undefined ? 0.8 : 1) * half,
        folded: false,
        wordLemma: row.lemma_id,
      },
    ];
  });
}

/** Roots and lemmas of the selected words. */
async function soughtOfWords(
  { sql }: LinkSources,
  words: string,
  parts: readonly AyahPart[],
): Promise<Sought> {
  const anchors = parts.flatMap(({ sure, ayet, words: range }) => {
    if (range === null) return [];
    return Array.from({ length: range.last - range.first + 1 }, (_, i) =>
      wordsAnchor(sure, ayet, range.first + i, range.first + i),
    );
  });
  const roots = new Set<number>();
  const lemmas = new Set<number>();
  if (anchors.length > 0) {
    const rows = await sql.all<MorphRow>(
      `SELECT anchor, root_id, lemma_id FROM ${words}.word_morph WHERE anchor IN (${marks(anchors.length)})`,
      anchors,
    );
    for (const row of rows) {
      if (row.root_id !== null) roots.add(row.root_id);
      if (row.lemma_id !== null) lemmas.add(row.lemma_id);
    }
  }
  return { roots, lemmas };
}

// --- the same words, found on the device ----------------------------------------------------------------------------

/** Units of one kind that have the words of `match` (an FTS5 expression of packages/search). */
async function sameWords(
  { sql }: LinkSources,
  match: string | null,
  kind: 'ayet' | 'meal',
  skip: ReadonlySet<string>,
): Promise<LinkCandidate[]> {
  if (match === null) return [];
  const anchors = await anchorsWithWords(sql, match, kind);
  return anchors
    .filter((anchor) => !skip.has(anchor))
    .map((anchor) => ({
      target: anchor,
      reason: { type: 'ifade', rootId: null, lemmaId: null, subtype: null },
      cls: 'ifade',
      score: 1,
      folded: false,
    }));
}

const phraseMatch = (text: string): string | null =>
  buildFtsQuery(`"${text.replaceAll('"', ' ')}"`).match;

/** A phrase inside one ayah is looked up in the other ayahs. */
async function sameArabic(
  sources: LinkSources,
  parts: readonly AyahPart[],
): Promise<LinkCandidate[]> {
  const [part, ...more] = parts;
  if (part?.words == null || more.length > 0 || part.words.first === part.words.last) return [];
  const rows = await sources.sql.all<{ text_uthmani: string }>(
    'SELECT text_uthmani FROM quran_word WHERE ayah_index = ? AND word BETWEEN ? AND ? ORDER BY word',
    [ayahIndex(part.sure, part.ayet), part.words.first, part.words.last],
  );
  const phrase = rows.map((row) => row.text_uthmani).join(' ');
  const found = await sameWords(sources, phraseMatch(phrase), 'ayet', new Set([unitAnchor(part)]));
  return withOwnWords(sources, found, normalizeAr(phrase));
}

/**
 * The search row of the first ayah of a surah also holds the unnumbered besmele. Such an ayah stays only when its own
 * words have the phrase.
 */
async function withOwnWords(
  { sql }: LinkSources,
  found: LinkCandidate[],
  phrase: string,
): Promise<LinkCandidate[]> {
  const opening = new Map(
    found.flatMap(({ target }): Array<[number, string]> => {
      const ref = tryParse(target)?.anchor;
      return ref?.t === 'q' && opensWithBesmele(ref.sure, ref.ayet)
        ? [[ayahIndex(ref.sure, ref.ayet), target]]
        : [];
    }),
  );
  if (opening.size === 0) return found;
  const rows = await sql.all<{ ayah_index: number; text_uthmani: string }>(
    `SELECT ayah_index, text_uthmani FROM quran_word WHERE ayah_index IN (${marks(opening.size)})
      ORDER BY ayah_index, word`,
    [...opening.keys()],
  );
  const own = new Map<number, string[]>();
  for (const row of rows) {
    const words = own.get(row.ayah_index) ?? [];
    words.push(row.text_uthmani);
    own.set(row.ayah_index, words);
  }
  const without = new Set(
    [...opening].flatMap(([index, target]) =>
      ` ${normalizeAr((own.get(index) ?? []).join(' '))} `.includes(` ${phrase} `) ? [] : [target],
    ),
  );
  return found.filter((candidate) => !without.has(candidate.target));
}

/** A word or a phrase of a meal is looked up in the other meal paragraphs. */
function sameTurkish(sources: LinkSources, parts: readonly MealSpan[]): Promise<LinkCandidate[]> {
  const [part, ...more] = parts;
  if (part === undefined || more.length > 0) return Promise.resolve([]);
  const count = wordRanges(part.text).length;
  const match =
    count === 1
      ? buildFtsQuery(part.text, { stem: stemTr }).match
      : count > 1
        ? phraseMatch(part.text)
        : null;
  return sameWords(sources, match, 'meal', new Set([part.anchor]));
}

/** Roots of the selected Turkish words: from the index of the paragraph, else from the form of a single word. */
async function turkishRoots(
  { sql }: LinkSources,
  words: string,
  parts: readonly MealSpan[],
): Promise<Sought> {
  const found: TurkishRoot[] = [];
  for (const part of parts) {
    const indexed = await sql.all<TurkishRoot>(
      `SELECT root_id, etymological_only FROM ${words}.tr_root_index
        WHERE anchor = ? AND span_start < ? AND span_end > ?`,
      [part.anchor, part.end, part.start],
    );
    found.push(...indexed);
    const [word, ...more] = wordRanges(part.text);
    if (indexed.length > 0 || word === undefined || more.length > 0) continue;
    const key = normalizeTr(createOffsetMap(part.text).slice(word.start, word.end), 'dar');
    found.push(...(await rootsOfForm(sql, words, key)));
  }
  const roots = new Set(found.map((row) => row.root_id));
  const direct = new Set(
    found.filter((row) => row.etymological_only === 0).map((row) => row.root_id),
  );
  return {
    roots,
    lemmas: new Set(),
    etymological: new Set([...roots].filter((root) => !direct.has(root))),
  };
}

// --- the panel -------------------------------------------------------------------------------------------------------

async function candidatesOf(sources: LinkSources, query: LinkQuery): Promise<LinkCandidate[]> {
  const words = sources.words === null ? null : checkedSchema(sources.words);
  if (query.kind === 'kok' || query.kind === 'lemma') {
    if (words === null) return [];
    const skip = new Map(query.from.map((part) => [unitAnchor(part), part]));
    const sought =
      query.kind === 'kok'
        ? { roots: new Set([query.rootId]), lemmas: new Set<number>() }
        : { roots: new Set<number>(), lemmas: new Set([query.lemmaId]) };
    return morphCandidates(sources, words, sought, skip);
  }

  if (query.kind === 'meal') {
    const own = query.parts.map((part): LinkCandidate => ({
      target: unitAnchor(part),
      reason: { type: 'yapisal', rootId: null, lemmaId: null, subtype: 'meal' },
      cls: 'kesin',
      score: 1,
      folded: false,
    }));
    const [byRoot, byText] = await Promise.all([
      words === null
        ? Promise.resolve([])
        : turkishRoots(sources, words, query.parts).then((sought) =>
            morphCandidates(sources, words, sought, new Map()),
          ),
      sameTurkish(sources, query.parts),
    ]);
    return [...own, ...byRoot, ...byText];
  }

  const units = new Map(query.parts.map((part) => [unitAnchor(part), part]));
  const whole = new Map([...units].filter(([, part]) => part.words === null));
  const partial = new Map([...units].filter(([, part]) => part.words !== null));
  const [wholeEdges, partialEdges, byWord, byText] = await Promise.all([
    edgesOf(sources, whole, true),
    edgesOf(sources, partial, false),
    words === null
      ? Promise.resolve([])
      : soughtOfWords(sources, words, query.parts).then((sought) =>
          morphCandidates(sources, words, sought, units),
        ),
    sameArabic(sources, query.parts),
  ]);
  const edges = [...wholeEdges, ...partialEdges];
  const shared = new Set(edges.flatMap((edge) => edge.evidence.shared.map((s) => s.lemma ?? 0)));
  shared.delete(0);
  const lemmaRoots = new Map(
    words === null
      ? []
      : (await lemmaRows(sources.sql, words, shared)).map((row) => [row.id, row.root_id]),
  );
  const meals = await mealsOf(sources, query.parts);
  return [
    ...edges
      .flatMap((edge) => edgeCandidates(edge, lemmaRoots))
      // Links among the selected ayahs are not listed.
      .filter((candidate) => {
        const anchor = tryParse(candidate.target)?.anchor;
        return anchor?.t !== 'q' || !units.has(unitAnchor(anchor));
      }),
    ...byWord,
    ...byText,
    ...meals,
  ];
}

/** The translations of the selected ayahs: derived from the anchor, not stored in xref_idx. */
async function mealsOf({ sql }: LinkSources, parts: readonly AyahPart[]): Promise<LinkCandidate[]> {
  const indexes = parts.map((part) => ayahIndex(part.sure, part.ayet));
  if (indexes.length === 0) return [];
  const rows = await sql.all<{ anchor: string }>(
    `SELECT anchor FROM unit
      WHERE kind = 'meal' AND text <> '' AND ayah_first <= ? AND ayah_last >= ?`,
    [Math.max(...indexes), Math.min(...indexes)],
  );
  return rows.map(({ anchor }) => ({
    target: anchor,
    reason: { type: 'yapisal', rootId: null, lemmaId: null, subtype: 'meal' },
    cls: 'kesin',
    score: 1,
    folded: false,
  }));
}

function mealOf(anchor: string): string | null {
  const ref = tryParse(anchor)?.anchor;
  return ref?.t === 'meal' ? ref.meal : null;
}

/** The rows of the panel for one query, with the names that its reason chips need. */
export async function loadLinks(sources: LinkSources, query: LinkQuery): Promise<LinkData> {
  const results = mergeLinks(await candidatesOf(sources, query)).filter(
    (result) => result.group !== 'meal' || mealOf(result.key) === sources.meal,
  );
  const rootIds = new Set<number>();
  const lemmaIds = new Set<number>();
  for (const result of results) {
    for (const reason of result.reasons) {
      if (reason.rootId !== null) rootIds.add(reason.rootId);
      if (reason.lemmaId !== null) lemmaIds.add(reason.lemmaId);
    }
    for (const lemma of result.lemmas) lemmaIds.add(lemma);
  }
  const words = sources.words === null ? null : checkedSchema(sources.words);
  const [roots, lemmas] =
    words === null
      ? [[], []]
      : await Promise.all([
          rootRows(sources.sql, words, rootIds),
          lemmaRows(sources.sql, words, lemmaIds),
        ]);
  return {
    results,
    roots: new Map(roots.map((row) => [row.id, row.letters])),
    lemmas: new Map(lemmas.map((row) => [row.id, row.text])),
  };
}
