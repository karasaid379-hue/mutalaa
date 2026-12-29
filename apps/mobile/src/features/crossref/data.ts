// The content queries of the card and the panel (K-58 items 5 and 6). Only the content connection is used: core is its
// main schema and `kelime-kok` is attached while a query runs. Without that pack the card and the panel still work.
import { ayahIndex, createOffsetMap, format, tryParse } from '@mutalaa/anchors';
import {
  loadAyahs,
  loadLinks,
  loadMeals,
  loadRowTexts,
  loadWordInfo,
  quranText,
  selectionParts,
  type LinkData,
  type LinkQuery,
  type LinkResult,
  type MealSpan,
  type SqlExecutor,
  type WordInfo,
} from '@mutalaa/reader-core';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { useDatabases } from '@/db/DbGate';
import { installedPackRow, type DeviceDb } from '@/db/device';
import type { ContentDb } from '@/db/content';
import type { PackRef } from '@/db/paths';
import { MEAL_IDS } from '@/features/settings';
import { flavor } from '@/lib/env';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

import type { PanelQuery } from './types';

export const WORD_PACK = 'kelime-kok';

/** Rows that are slower than this show a skeleton (A25.4). */
export const SKELETON_MS = 150;

/** The installed word pack; null when it is not on the device. */
export function wordPack(device: DeviceDb): PackRef | null {
  const row = installedPackRow(device, WORD_PACK);
  return row?.state === 'active' ? { packId: row.packId, version: row.version } : null;
}

export function useWordPack(): PackRef | null {
  const { device } = useDatabases();
  return useMemo(() => wordPack(device), [device]);
}

/** Runs `query` with the schema of the word pack, or without the pack. */
function withPack<R>(
  content: ContentDb,
  pack: PackRef | null,
  query: (sql: SqlExecutor, words: string | null) => Promise<R>,
): Promise<R> {
  if (pack === null) return content.use([], (sql) => query(sql, null));
  return content.use([pack], (sql, schemas) => query(sql, schemas[0]!));
}

/** The developer log of the times (A25.4); no text and no anchor leaves by it. */
export function logTime(label: string, since: number): void {
  if (__DEV__) console.info(`${label}: ${Math.round(performance.now() - since)} ms`);
}

/** `q:S:A:i` and its numbers. */
function wordOf(anchor: string): { sure: number; ayet: number; word: number } {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q' || ref.ilk === undefined) throw new RangeError('not a word anchor');
  return { sure: ref.sure, ayet: ref.ayet, word: ref.ilk };
}

export interface CardData {
  readonly sure: number;
  readonly ayet: number;
  readonly word: number;
  /** The slice of unit.text, as "Kopyala" takes it. */
  readonly text: string;
  /** null without the word pack, or when the pack does not have the word. */
  readonly info: WordInfo | null;
}

export function useWordCard(anchor: string, pack: PackRef | null) {
  const { content } = useDatabases();
  return useQuery({
    ...contentQuery,
    queryKey: qk.card(anchor, pack?.version ?? '', content.coreVersion),
    retry: false,
    queryFn: async (): Promise<CardData> => {
      const started = performance.now();
      const { sure, ayet, word } = wordOf(anchor);
      const index = ayahIndex(sure, ayet);
      try {
        return await withPack(content, pack, async (sql, words) => {
          const [ayah] = await loadAyahs(sql, { first: index, last: index });
          const card = {
            sure,
            ayet,
            word,
            text: quranText(ayah!, { first: word, last: word }),
            info: words === null ? null : await loadWordInfo(sql, words, anchor, flavor),
          };
          logTime('kelime karti sorgusu', started);
          return card;
        });
      } catch (error) {
        // The errors of the text checks name the ayah and the rule, never the text.
        captureError(error, { errorKind: 'kelime_karti' });
        throw error;
      }
    },
  });
}

/** The texts of the selected meal paragraphs, for the search of the same words. */
async function mealSpans(sql: SqlExecutor, query: PanelQuery): Promise<MealSpan[]> {
  if (query.kind !== 'selection' || query.selection.kind !== 'meal') return [];
  const first = tryParse(query.selection.segments[0] ?? '')?.anchor;
  const meal = first?.t === 'meal' ? MEAL_IDS.find((id) => id === first.meal) : undefined;
  const parts = selectionParts(query.selection);
  const [start] = parts;
  const end = parts.at(-1);
  if (meal === undefined || start === undefined || end === undefined) return [];
  const range = { first: ayahIndex(start.sure, start.ayet), last: ayahIndex(end.sure, end.ayet) };
  const results = await loadMeals(sql, meal, range);
  return parts.flatMap(({ sure, ayet, span }): MealSpan[] => {
    const result = results[ayahIndex(sure, ayet) - range.first];
    if (result?.state !== 'normal' && result?.state !== 'birlesik') return [];
    const offsets = createOffsetMap(result.text);
    const from = span?.start ?? 0;
    const to = span?.end ?? offsets.length;
    return [
      {
        anchor: format({ anchor: { t: 'meal', meal, sure, ayet } }),
        sure,
        ayet,
        start: from,
        end: to,
        text: offsets.slice(from, to),
      },
    ];
  });
}

/** The query of the reader-core for a step of the panel, and the words that its rows may mark. */
async function linkQueryOf(
  sql: SqlExecutor,
  query: PanelQuery,
): Promise<{ query: LinkQuery; selected: string }> {
  if (query.kind !== 'selection') {
    const { sure, ayet, word } = wordOf(query.anchor);
    const part = { sure, ayet, words: { first: word, last: word } };
    if (query.kind === 'root') {
      return { query: { kind: 'kok', rootId: query.rootId, from: [part] }, selected: '' };
    }
    if (query.kind === 'lemma') {
      return { query: { kind: 'lemma', lemmaId: query.lemmaId, from: [part] }, selected: '' };
    }
    return { query: { kind: 'kuran', parts: [part] }, selected: '' };
  }

  if (query.selection.kind === 'meal') {
    const parts = await mealSpans(sql, query);
    return { query: { kind: 'meal', parts }, selected: parts.map((part) => part.text).join(' ') };
  }

  const parts = selectionParts(query.selection).map(({ sure, ayet, words }) => ({
    sure,
    ayet,
    words,
  }));
  const [only, ...more] = parts;
  let selected = '';
  // A phrase inside one ayah is looked up in the others; its words are marked there.
  if (only?.words != null && more.length === 0) {
    const index = ayahIndex(only.sure, only.ayet);
    const [ayah] = await loadAyahs(sql, { first: index, last: index });
    selected = quranText(ayah!, only.words);
  }
  return { query: { kind: 'kuran', parts }, selected };
}

export interface PanelData {
  readonly links: LinkData;
  readonly selected: string;
}

/**
 * The rows of a step of the panel, with `kelime-kok` attached when it is there. Of the translations only `meal`, the
 * one that the reader shows, is listed.
 */
export function askLinks(
  content: ContentDb,
  pack: PackRef | null,
  meal: string | null,
  query: PanelQuery,
): Promise<PanelData> {
  return withPack(content, pack, async (sql, words) => {
    const asked = await linkQueryOf(sql, query);
    const xref = words === null ? ['main'] : ['main', words];
    const links = await loadLinks({ sql, xref, words, meal }, asked.query);
    return { links, selected: asked.selected };
  });
}

export function useLinks(query: PanelQuery, pack: PackRef | null, meal: string | null) {
  const { content } = useDatabases();
  const key = JSON.stringify(query);
  return useQuery({
    ...contentQuery,
    queryKey: qk.links(key, pack?.version ?? '', meal ?? '', content.coreVersion),
    retry: false,
    queryFn: async (): Promise<PanelData> => {
      const started = performance.now();
      try {
        const found = await askLinks(content, pack, meal, query);
        logTime('baglanti sorgusu', started);
        return found;
      } catch (error) {
        captureError(error, { errorKind: 'baglanti' });
        throw error;
      }
    },
  });
}

/** Texts of the rows that are on the screen; the ones already read stay while more are asked for. */
export function useRowTexts(rows: readonly LinkResult[], selected: string) {
  const { sql, coreVersion } = useDatabases().content;
  const keys = rows.map((row) => row.open).join(' ');
  return useQuery({
    ...contentQuery,
    queryKey: qk.rowTexts(keys, selected, coreVersion),
    placeholderData: keepPreviousData,
    retry: false,
    queryFn: () => loadRowTexts(sql, rows, selected),
  });
}

/** True while `pending` has lasted longer than a skeleton waits. */
export function useSlow(pending: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSlow(true), SKELETON_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [pending]);
  return pending && slow;
}
