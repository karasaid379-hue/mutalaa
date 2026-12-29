// What a deep link asks the reader to do (K-58 item 10). A25 opens the addresses of the Quran; the other kinds of
// anchor come with their screens (A31). Nothing is rounded: an address that the content does not have is not one.
import { format, fromRoute } from '@mutalaa/anchors';
import {
  MAX_SELECTION_AYAHS,
  resolveAnchor,
  type SqlExecutor,
  type TextSelection,
} from '@mutalaa/reader-core';

import { selectionStudy, wordStudy } from '@/features/crossref';
import type { MessageKey } from '@/lib/i18n';

import type { PlaceJump } from '../hooks/useReader';
import { wordPlace } from './word-place';

export type LinkOutcome = { readonly jump: PlaceJump } | { readonly warning: MessageKey };

export const INVALID_LINK = { warning: 'derinBaglanti.gecersiz' } as const;

/** The first part of the path of an anchor; other paths are not links of the app's content. */
const PREFIXES: ReadonlySet<string> = new Set([
  'q',
  'meal',
  'tf',
  'tfb',
  'rn',
  'h',
  'ht',
  'k',
  'konu',
]);

export const isAnchorPath = (parts: readonly string[]): boolean => PREFIXES.has(parts[0] ?? '');

const PANEL = { sheet: 'kelime' } as const;

/** `url` without its `panel` query, which is read apart: an anchor route does not take it. */
export async function readLink(
  sql: SqlExecutor,
  url: string,
  panel: string | undefined,
): Promise<LinkOutcome> {
  if (panel !== undefined && panel !== 'baglantilar') return INVALID_LINK;
  const ref = fromRoute(url);
  if (ref === null) return INVALID_LINK;
  const a = ref.anchor;
  if (a.t !== 'q' && a.t !== 'qa') return { warning: 'derinBaglanti.yok' };
  // The Quran is in `core`, and an ayah of it is never retired: the states of another pack come with its targets.
  const found = await resolveAnchor(
    { sql, locate: () => ({ state: 'acik', schema: 'main', schemaVersion: 1 }) },
    format(ref),
  );
  // `rangeLost`: a word that the ayah does not have.
  if (found.state !== 'etkin' || found.rangeLost) return INVALID_LINK;

  const { sure } = a;
  const ayet = a.t === 'qa' ? a.ilk : a.ayet;
  const anchor = format({ anchor: { t: 'q', sure, ayet } });
  const base = { kind: 'atlama', anchor, view: 'mushaf-c', link: true } as const;
  const now = performance.now();
  /** What is picked, with its panel when the link asks for it. */
  const picked = (selection: TextSelection): PlaceJump['after'] => ({
    selecting: true,
    selection,
    ...(panel === undefined ? {} : { ...PANEL, study: selectionStudy(selection, now) }),
  });

  if (a.t === 'qa') {
    // More than the toolbar takes is opened and not picked.
    if (a.son - a.ilk + 1 > MAX_SELECTION_AYAHS) {
      return { jump: { ...base, after: { warning: 'secim.sinir' } } };
    }
    const segments = Array.from({ length: a.son - a.ilk + 1 }, (_, i) =>
      format({ anchor: { t: 'q', sure, ayet: a.ilk + i } }),
    );
    return { jump: { ...base, after: picked({ kind: 'kuran', segments }) } };
  }
  if (a.ilk === undefined) {
    const study = selectionStudy({ kind: 'kuran', segments: [anchor] }, now);
    return { jump: { ...base, after: panel === undefined ? undefined : { ...PANEL, study } } };
  }
  const word = format({ anchor: { t: 'q', sure, ayet, ilk: a.ilk } });
  const at = await wordPlace(sql, word);
  if (at === null) return INVALID_LINK;
  if (a.son !== undefined) {
    return {
      jump: { ...base, ...at, after: picked({ kind: 'kuran', segments: [format(ref)] }) },
    };
  }
  const study = wordStudy(word, now);
  return {
    jump: {
      ...base,
      ...at,
      after: { ...PANEL, study: panel === undefined ? study : { ...study, expanded: true } },
    },
  };
}
