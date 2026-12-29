// Bağlantılar (K-58 item 6; Bağlantı modeli §6 and §10): the rows of several sources become one result per target,
// with its reasons, its class and its place in the panel. Pure functions; the queries are in load.ts.
import { ayahIndex, format, tryParse, unitOf, type Anchor } from '@mutalaa/anchors';

export type LinkGroup = 'kuran' | 'meal' | 'tefsir' | 'hadis' | 'risale' | 'kitap';

/** The groups of the panel, in their fixed order. */
export const LINK_GROUPS: readonly LinkGroup[] = [
  'kuran',
  'meal',
  'tefsir',
  'hadis',
  'risale',
  'kitap',
];

/** `ifade`: the same words, found on the device. `yapisal`: derived from the anchor. */
export type LinkType =
  | 'atif'
  | 'iktibas'
  | 'ima'
  | 'kok'
  | 'lemma'
  | 'konu'
  | 'benzer_ayet'
  | 'anlamsal'
  | 'ifade'
  | 'yapisal';

/** `kesin`: approved by a person or derived from the anchor. `sozluk`: tied through the approved lexicon. */
export type LinkClass =
  'kesin' | 'sozluk' | 'ifade' | 'yuksek' | 'orta' | 'dusuk' | 'aday' | 'makine';

const RANK: Readonly<Record<LinkClass, number>> = {
  kesin: 0,
  sozluk: 0,
  ifade: 1,
  yuksek: 1,
  orta: 2,
  dusuk: 3,
  aday: 4,
  makine: 5,
};

export interface LinkReason {
  readonly type: LinkType;
  /** Root of a `kok` reason, and of the lemma of a `lemma` reason. */
  readonly rootId: number | null;
  readonly lemmaId: number | null;
  /** `evidence.subtype`, for example 'alim'. */
  readonly subtype: string | null;
}

/** One target as one row of a source gives it. */
export interface LinkCandidate {
  /** Anchor of the target, of a word when the source knows it. */
  readonly target: string;
  readonly reason: LinkReason;
  readonly cls: LinkClass;
  readonly score: number;
  /** Shown under "Daha fazla (otomatik)". */
  readonly folded: boolean;
  /** Lemma of the word that matched; the root view filters by it. */
  readonly wordLemma?: number | null;
}

export interface LinkResult {
  /** Unit of the target: one row of the panel, and its `testID`. */
  readonly key: string;
  /** Anchor that a tap opens: the word of the strongest reason, or the unit. */
  readonly open: string;
  readonly group: LinkGroup;
  /** Each reason once, the strongest first. */
  readonly reasons: readonly LinkReason[];
  readonly cls: LinkClass;
  readonly score: number;
  readonly folded: boolean;
  /** Ayah of the global order for Quran, meal and tafsir targets; 0 for the others. */
  readonly order: number;
  readonly lemmas: readonly number[];
}

function groupOf(anchor: Anchor): LinkGroup | null {
  switch (anchor.t) {
    case 'q':
    case 'qa':
      return 'kuran';
    case 'meal':
      return 'meal';
    case 'tf':
    case 'tfb':
      return 'tefsir';
    case 'h':
    case 'ht':
      return 'hadis';
    case 'rn':
      return 'risale';
    case 'k':
      return 'kitap';
    default:
      return null; // topics come with v1.x
  }
}

function orderOf(anchor: Anchor): number {
  if (anchor.t === 'q' || anchor.t === 'meal') return ayahIndex(anchor.sure, anchor.ayet);
  if (anchor.t === 'qa' || anchor.t === 'tf') return ayahIndex(anchor.sure, anchor.ilk);
  return 0;
}

const lemmaRank = (reason: LinkReason): number => (reason.type === 'lemma' ? 0 : 1);

/** Stronger first: class, a shared lemma before the rest, score. */
const byStrength = (a: LinkCandidate, b: LinkCandidate): number =>
  RANK[a.cls] - RANK[b.cls] || lemmaRank(a.reason) - lemmaRank(b.reason) || b.score - a.score;

function reasonKey(reason: LinkReason): string {
  if (reason.type === 'kok') return `kok:${reason.rootId}`;
  if (reason.type === 'lemma') return `lemma:${reason.lemmaId}`;
  return `${reason.type}:${reason.subtype ?? ''}`;
}

interface Member {
  readonly candidate: LinkCandidate;
  /** Word number of a word target. */
  readonly word: number | null;
}

interface Target {
  readonly group: LinkGroup;
  readonly order: number;
  readonly unit: Anchor;
  readonly members: Member[];
}

function resultOf(key: string, { group, order, unit, members }: Target): LinkResult {
  members.sort(
    (a, b) => byStrength(a.candidate, b.candidate) || (a.word ?? Infinity) - (b.word ?? Infinity),
  );
  const reasons = new Map<string, LinkReason>();
  const lemmas = new Set<number>();
  for (const { candidate } of members) {
    const id = reasonKey(candidate.reason);
    if (!reasons.has(id)) reasons.set(id, candidate.reason);
    if (candidate.wordLemma != null) lemmas.add(candidate.wordLemma);
  }
  // A shared lemma says more than its root: the root is not repeated (K-58 item 6).
  const lemmaRoots = new Set(
    [...reasons.values()].filter((r) => r.type === 'lemma').map((r) => r.rootId),
  );
  const best = members[0]!.candidate;
  const word = members.find((member) => member.word !== null)?.word ?? null;
  return {
    key,
    open:
      word !== null && unit.t === 'q'
        ? format({ anchor: { t: 'q', sure: unit.sure, ayet: unit.ayet, ilk: word } })
        : key,
    group,
    reasons: [...reasons.values()].filter((r) => !(r.type === 'kok' && lemmaRoots.has(r.rootId))),
    cls: best.cls,
    score: best.score,
    folded: members.every((member) => member.candidate.folded),
    order,
    lemmas: [...lemmas],
  };
}

/** One result per target unit. A candidate whose anchor cannot be read, or has no group, is left out. */
export function mergeLinks(candidates: readonly LinkCandidate[]): LinkResult[] {
  const targets = new Map<string, Target>();
  for (const candidate of candidates) {
    const ref = tryParse(candidate.target);
    if (ref === null) continue;
    const unit = unitOf(ref).anchor;
    const group = groupOf(unit);
    if (group === null) continue;
    const key = format({ anchor: unit });
    let target = targets.get(key);
    if (target === undefined) {
      target = { group, order: orderOf(unit), unit, members: [] };
      targets.set(key, target);
    }
    const { anchor } = ref;
    target.members.push({ candidate, word: anchor.t === 'q' ? (anchor.ilk ?? null) : null });
  }
  return Array.from(targets, ([key, target]) => resultOf(key, target));
}

/** `guven`: class and score; `metin`: the order of the mushaf or of the book. */
export type LinkOrder = 'guven' | 'metin';

export interface LinkSection {
  readonly group: LinkGroup;
  readonly open: readonly LinkResult[];
  readonly folded: readonly LinkResult[];
}

/** Rows of a group that are shown first, and the number that each further tap adds. */
export const FIRST_ROWS = 3;
export const MORE_ROWS = 20;
/** Reasons that a row shows; the others are counted as "+N". */
export const SHOWN_REASONS = 2;

const byKey = (a: LinkResult, b: LinkResult): number =>
  a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
const hasLemma = (result: LinkResult): number =>
  result.reasons.some((r) => r.type === 'lemma') ? 0 : 1;

const ORDERS: Readonly<Record<LinkOrder, (a: LinkResult, b: LinkResult) => number>> = {
  guven: (a, b) =>
    RANK[a.cls] - RANK[b.cls] ||
    hasLemma(a) - hasLemma(b) ||
    b.score - a.score ||
    a.order - b.order ||
    byKey(a, b),
  metin: (a, b) => a.order - b.order || byKey(a, b),
};

/** The results in the groups of the panel; a group without a row is left out. */
export function linkSections(
  results: readonly LinkResult[],
  order: LinkOrder = 'guven',
): LinkSection[] {
  const sorted = [...results].sort(ORDERS[order]);
  return LINK_GROUPS.flatMap((group) => {
    const rows = sorted.filter((result) => result.group === group);
    if (rows.length === 0) return [];
    return [{ group, open: rows.filter((r) => !r.folded), folded: rows.filter((r) => r.folded) }];
  });
}
