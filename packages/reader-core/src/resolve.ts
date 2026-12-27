// Where an anchor is today (K-47 items 3-6; Capa semasi 6).
//
// Two different facts are stored in two places. A retired unit is a row of `unit_redirect`: its anchor leads to its
// successors. A unit that was split stays in `unit`, it is still active; its `successors` say where the part of the old
// text went that is no longer in it. Offsets are code points; a successor moves [from, to) by `delta`.
import { format, tryParse, unitOf, type Anchor, type AnchorRef, type Span } from '@mutalaa/anchors';
import type { SqlExecutor } from './sql.js';

/** Redirect steps on one branch; the ninth is an error (K-47 item 4). */
export const MAX_REDIRECTS = 8;
/** First pack schema version with the table `unit_redirect` (K-47 item 6). */
export const REDIRECT_SCHEMA_VERSION = 2;

/** What the app knows about the pack of a unit. `schema` is the alias that the content connection gives. */
export type PackLocation =
  | { readonly state: 'acik'; readonly schema: string; readonly schemaVersion: number }
  | { readonly state: 'paket_yok' }
  /** Installed, but not visible in this build (installed_pack.state_reason = 'not_visible'). */
  | { readonly state: 'gorunur_degil' };

export interface ResolveContext {
  readonly sql: SqlExecutor;
  readonly locate: (unit: string, anchor: Anchor) => PackLocation | Promise<PackLocation>;
}

export type ResolveFault =
  /** The input is not an anchor. */
  | 'capa'
  /** The stored successors break the contract (K-47 item 4). */
  | 'yonlendirme'
  | 'dongu'
  /** More than MAX_REDIRECTS steps. */
  | 'derinlik';

export interface ActiveTarget {
  readonly state: 'etkin';
  /** Most exact address that is valid now, for example `rn:…:p4@10-20`; the unit when there is no range. */
  readonly anchor: string;
  readonly unit: string;
  /**
   * Range inside the text of the unit; null: the whole unit. When a retired unit was asked for without a range, this
   * is the part of the successor that holds its text. Word ranges are in `anchor` only.
   */
  readonly span: Span | null;
  /** A range was asked for, but it has no safe place in this text: go to the unit, mark nothing (span is null). */
  readonly rangeLost: boolean;
}

export type ResolvedTarget =
  | ActiveTarget
  | {
      readonly state: 'paket_yok' | 'gorunur_degil' | 'bulunamadi';
      readonly anchor: string;
    }
  | { readonly state: 'bozuk'; readonly anchor: string; readonly reason: ResolveFault };

export type ResolveResult =
  /**
   * `moved`: where the asked range went when the unit was split; empty when the range is still here. For a sentence that
   * is not here any more: the units that took text from this one, without a range.
   */
  | (ActiveTarget & { readonly moved: readonly ResolvedTarget[] })
  /** Every target, in stored order; also the ones that cannot be opened. The app never picks one by itself. */
  | {
      readonly state: 'yonlendirildi';
      readonly anchor: string;
      readonly targets: readonly ResolvedTarget[];
    }
  | Exclude<ResolvedTarget, ActiveTarget>;

export interface Successor {
  readonly anchor: string;
  /** Absent: navigation only. */
  readonly move?: { readonly from: number; readonly to: number; readonly delta: number };
}

/** The successors list, or null when it breaks the contract. */
export function parseSuccessors(json: string): Successor[] | null {
  let list: unknown;
  try {
    list = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(list) || list.length === 0) return null;
  const out: Successor[] = [];
  for (const item of list as unknown[]) {
    if (typeof item !== 'object' || item === null) return null;
    const { anchor, from, to, delta } = item as Record<string, unknown>;
    const ref = typeof anchor === 'string' ? tryParse(anchor) : null;
    if (typeof anchor !== 'string' || ref === null || !isUnit(ref)) return null;
    if (out.some((other) => other.anchor === anchor)) return null;
    if (from === undefined && to === undefined && delta === undefined) {
      out.push({ anchor });
      continue;
    }
    if (!isInt(from) || !isInt(to) || !isInt(delta)) return null;
    if (from < 0 || from >= to || from + delta < 0) return null;
    if (out.some(({ move }) => move !== undefined && from < move.to && move.from < to)) return null;
    out.push({ anchor, move: { from, to, delta } });
  }
  return out;
}

function isInt(value: unknown): value is number {
  return Number.isSafeInteger(value);
}

/** True for the address of one stored unit: no range, word or sentence, and a kind that has text. */
function isUnit(ref: AnchorRef): boolean {
  if (ref.anchor.t === 'qa' || ref.anchor.t === 'konu') return false;
  return format(unitOf(ref)) === format(ref);
}

type Found =
  | {
      readonly state: 'etkin';
      readonly schema: string;
      readonly length: number;
      readonly successors: string | null;
      readonly sentences: string | null;
    }
  | { readonly state: 'emekli'; readonly successors: readonly Successor[] | null }
  | { readonly state: 'paket_yok' | 'gorunur_degil' | 'bulunamadi' };

const SCHEMA_NAME = /^[a-z_][a-z0-9_]*$/;

async function readUnit({ sql, locate }: ResolveContext, unit: string): Promise<Found> {
  const ref = tryParse(unit);
  if (ref === null) return { state: 'bulunamadi' };
  const place = await locate(unit, ref.anchor);
  if (place.state !== 'acik') return { state: place.state };
  const { schema, schemaVersion } = place;
  if (!SCHEMA_NAME.test(schema)) throw new Error(`Sema adi gecersiz: ${JSON.stringify(schema)}`);
  // length() of SQLite counts code points.
  const row = await sql.get<{
    length: number;
    successors: string | null;
    sentences: string | null;
  }>(`SELECT length(text) AS length, successors, sentences FROM ${schema}.unit WHERE anchor = ?`, [
    unit,
  ]);
  if (row !== null) return { state: 'etkin', schema, ...row };
  if (schemaVersion < REDIRECT_SCHEMA_VERSION) return { state: 'bulunamadi' };
  const redirect = await sql.get<{ successors: string }>(
    `SELECT successors FROM ${schema}.unit_redirect WHERE anchor = ?`,
    [unit],
  );
  if (redirect === null) return { state: 'bulunamadi' };
  return { state: 'emekli', successors: parseSuccessors(redirect.successors) };
}

/**
 * A place on the way: a range of the unit, or null for all of it. `lost`: what was asked for is not carried exactly any
 * more; the range is still followed, because it leads to the right unit, but it is not given to the caller.
 */
interface Place {
  readonly span: Span | null;
  readonly lost: boolean;
}

/** Part of the range that the successor takes, in the old text; all that it takes when there is no range. */
function takenBy({ move }: Successor, span: Span | null): Span | null {
  if (move === undefined) return null;
  const start = Math.max(span?.start ?? move.from, move.from);
  const end = Math.min(span?.end ?? move.to, move.to);
  return start < end ? { start, end } : null;
}

/** True when the successors take the whole range between them; their source ranges never overlap. */
function takeAll(successors: readonly Successor[], span: Span | null): boolean {
  if (span === null) return true;
  const taken = successors.reduce((sum, successor) => {
    const part = takenBy(successor, span);
    return part === null ? sum : sum + part.end - part.start;
  }, 0);
  return taken === span.end - span.start;
}

/**
 * Place in the successor. All of a retired unit becomes the part of the successor that holds its text. A step without
 * such a part (navigation only, or an ayah, which takes no `@` range) is `lost` for good: a range that a later step
 * gives is the place of another text.
 */
function carry(successor: Successor, { span, lost }: Place): Place {
  const part = successor.anchor.startsWith('q:') ? null : takenBy(successor, span);
  if (part === null) return { span: null, lost: true };
  const delta = successor.move?.delta ?? 0;
  return { span: { start: part.start + delta, end: part.end + delta }, lost };
}

/** Same address and same range, or the same problem at the same address: given once, where it was first seen. */
function distinct(targets: readonly ResolvedTarget[]): ResolvedTarget[] {
  const seen = new Set<string>();
  return targets.filter((target) => {
    const reason = target.state === 'bozuk' ? target.reason : '';
    const key = `${target.state} ${reason} ${target.anchor}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function resolveAnchor(
  context: ResolveContext,
  input: string,
): Promise<ResolveResult> {
  const ref = tryParse(input);
  if (ref === null) return { state: 'bozuk', anchor: input, reason: 'capa' };

  const a = ref.anchor;
  const canonical = format(ref);
  const sentence = a.t === 'rn' ? a.s : undefined;
  const asked = ref.span !== undefined || sentence !== undefined;

  const activeAt = (unit: string, { span, lost }: Place, length: number): ActiveTarget => {
    const all = !asked && span?.start === 0 && span.end === length;
    const target = tryParse(unit);
    if (span === null || lost || all || target === null) {
      return { state: 'etkin', anchor: unit, unit, span: null, rangeLost: asked && lost };
    }
    const anchor = format({ anchor: target.anchor, span });
    return { state: 'etkin', anchor, unit, span, rangeLost: false };
  };

  const cache = new Map<string, Promise<Found>>();
  const find = (unit: string): Promise<Found> => {
    const known = cache.get(unit) ?? readUnit(context, unit);
    cache.set(unit, known);
    return known;
  };

  /** `path`: units that led here, one per redirect step. Each branch has its own, so branches may meet again. */
  async function visit(
    unit: string,
    place: Place,
    path: readonly string[],
  ): Promise<ResolvedTarget[]> {
    const found = await find(unit);
    if (found.state === 'etkin') {
      const { self, moved, whole } = await settle(unit, found, place, path);
      return whole ? moved : [self, ...moved];
    }
    if (found.state !== 'emekli') return [{ state: found.state, anchor: unit }];
    const broken = (reason: ResolveFault): ResolvedTarget[] => [
      { state: 'bozuk', anchor: unit, reason },
    ];
    if (path.includes(unit)) return broken('dongu');
    if (found.successors === null) return broken('yonlendirme');
    if (path.length >= MAX_REDIRECTS) return broken('derinlik');
    // A range that is only partly in the successors is not cut silently: none of them marks anything.
    const lost = place.lost || !takeAll(found.successors, place.span);
    return follow(found.successors, { ...place, lost }, [...path, unit]);
  }

  async function follow(
    successors: readonly Successor[],
    place: Place,
    path: readonly string[],
  ): Promise<ResolvedTarget[]> {
    const out: ResolvedTarget[] = [];
    for (const successor of successors) {
      out.push(...(await visit(successor.anchor, carry(successor, place), path)));
    }
    return out;
  }

  /**
   * A range that ends inside the text stays. One that goes past the end belongs to an older text: the part that a split
   * moved is followed, the rest is dropped, because showing it could mark the wrong words. `whole`: all of it moved.
   *
   * Limit: an anchor does not say which version of the text it was made for. When the text of a split unit grew again,
   * an old range can fit into it and stays here as it is, although its words are in a successor. Nothing in the pack
   * tells the two cases apart. The caller has to: it compares the content_hash and the quote that are stored with the
   * record (Capa semasi 9; A25).
   */
  async function settle(
    unit: string,
    found: Extract<Found, { state: 'etkin' }>,
    place: Place,
    path: readonly string[],
  ): Promise<{ self: ActiveTarget; moved: ResolvedTarget[]; whole: boolean }> {
    const { span } = place;
    if (span === null || span.end <= found.length) {
      return { self: activeAt(unit, place, found.length), moved: [], whole: false };
    }
    const self = activeAt(unit, { span: null, lost: true }, found.length);
    const next = [...path, unit];
    const taking =
      next.length <= MAX_REDIRECTS
        ? splitOff(found).filter(
            (successor) =>
              !next.includes(successor.anchor) && carry(successor, place).span !== null,
          )
        : [];
    return { self, moved: await follow(taking, place, next), whole: takeAll(taking, span) };
  }

  // An ayah range has no unit of its own: its first ayah stands for it.
  const unit =
    a.t === 'qa' ? format({ anchor: { t: 'q', sure: a.sure, ayet: a.ilk } }) : format(unitOf(ref));
  const found = await find(unit);

  if (found.state === 'emekli') {
    // Sentence limits belong to a text, and a retired unit has none: its sentence leads to the unit only.
    const place = { span: ref.span ?? null, lost: sentence !== undefined };
    const targets = distinct(await visit(unit, place, []));
    const [first] = targets;
    if (first?.state === 'bozuk' && targets.every(({ state }) => state === 'bozuk')) {
      return { state: 'bozuk', anchor: canonical, reason: first.reason };
    }
    return { state: 'yonlendirildi', anchor: canonical, targets };
  }
  if (found.state !== 'etkin') return { state: found.state, anchor: canonical };

  const here = (span: Span | null): ResolveResult => ({
    state: 'etkin',
    anchor: canonical,
    unit,
    span,
    rangeLost: false,
    moved: [],
  });
  const unitOnly: ResolveResult = {
    state: 'etkin',
    anchor: unit,
    unit,
    span: null,
    rangeLost: true,
    moved: [],
  };
  if (a.t === 'qa') return here(null);
  if (a.t === 'q' && a.ilk !== undefined) {
    const last = format({ anchor: { t: 'q', sure: a.sure, ayet: a.ayet, ilk: a.son ?? a.ilk } });
    const word = await context.sql.get<{ word: number }>(
      `SELECT word FROM ${found.schema}.quran_word WHERE anchor = ?`,
      [last],
    );
    return word === null ? unitOnly : here(null);
  }
  if (sentence !== undefined) {
    const span = sentenceSpan(found.sentences, sentence, found.length);
    if (span !== null) return here(span);
    // It may have gone with a split. The old limits are not stored, so every successor is given, without a range.
    const moved = await follow(splitOff(found), { span: null, lost: true }, [unit]);
    return { ...unitOnly, moved: distinct(moved) };
  }
  const { self, moved } = await settle(unit, found, { span: ref.span ?? null, lost: false }, []);
  return { ...self, moved: distinct(moved) };
}

/** Successors of an active unit: where a split took text to. Damaged data does not hide a unit that can be read. */
function splitOff({ successors }: Extract<Found, { state: 'etkin' }>): readonly Successor[] {
  return successors === null ? [] : (parseSuccessors(successors) ?? []);
}

/** Range of sentence `no` (from 1); unit.sentences is a JSON list of [start, end) pairs. */
function sentenceSpan(json: string | null, no: number, length: number): Span | null {
  if (json === null) return null;
  let list: unknown;
  try {
    list = JSON.parse(json);
  } catch {
    return null;
  }
  const pair: unknown = Array.isArray(list) ? list[no - 1] : undefined;
  if (!Array.isArray(pair) || pair.length !== 2) return null;
  const [start, end] = pair as unknown[];
  if (!isInt(start) || !isInt(end) || start < 0 || start >= end || end > length) return null;
  return { start, end };
}
