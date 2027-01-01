// The lines of a page of Mushaf A from `core`, with the text of its ayahs (A26.3).
import { drawLines, loadPageLines, type DrawnLine, type SegmentedAyah } from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { useDatabases } from '@/db/DbGate';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

import type { Surahs } from '../components/page-label';
import type { AyahContent } from '../hooks/useAyahs';

/** What a page of Mushaf A is drawn from. */
export interface LinedPage {
  readonly lines: readonly DrawnLine[];
  readonly ayahs: readonly SegmentedAyah[];
  readonly surahs: Surahs;
  /** Anchors of the ayahs of prostration: a screen reader says so (K-57 item 2). */
  readonly secde: ReadonlySet<string>;
}

export type PageLines =
  | { readonly state: 'yukleniyor' }
  | { readonly state: 'hata'; readonly retry: () => void }
  | { readonly state: 'hazir'; readonly drawn: LinedPage };

export function usePageLines(page: number, content: AyahContent): PageLines {
  const { sql, coreVersion } = useDatabases().content;
  const query = useQuery({
    ...contentQuery,
    queryKey: qk.pageLines(page, coreVersion),
    queryFn: () => loadPageLines(sql, page),
    retry: false,
  });
  const lines = query.data;
  const ready = content.state === 'hazir' ? content : null;
  const ayahs = ready?.ayahs;
  const surahs = ready?.surahs;
  const markers = ready?.markers;
  const made = useMemo((): LinedPage | { readonly error: unknown } | null => {
    if (
      lines === undefined ||
      ayahs === undefined ||
      surahs === undefined ||
      markers === undefined
    ) {
      return null;
    }
    try {
      const nameOf = (sure: number) => surahs.get(sure)?.name_ar;
      const secde = new Set(
        markers.filter(({ kind }) => kind === 'secde').map(({ anchor }) => anchor),
      );
      return { lines: drawLines(lines, ayahs, nameOf), ayahs, surahs, secde };
    } catch (error) {
      // The lines and the text of the pack do not belong together: the page is not drawn with a hole.
      return { error };
    }
  }, [ayahs, lines, markers, surahs]);

  const failure = query.error ?? (made !== null && 'error' in made ? made.error : null);
  useEffect(() => {
    if (failure === null) return;
    // The errors name an anchor or a page, never the text.
    captureError(failure, {
      errorKind: 'satir_duzeni',
      packId: 'core',
      packVersion: coreVersion,
    });
  }, [coreVersion, failure]);

  if (content.state === 'hata') return content;
  if (failure !== null) return { state: 'hata', retry: () => void query.refetch() };
  return made === null || 'error' in made
    ? { state: 'yukleniyor' }
    : { state: 'hazir', drawn: made };
}
