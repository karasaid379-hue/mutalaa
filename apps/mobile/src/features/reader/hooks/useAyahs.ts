// The ayahs of a range and their markers from `core` (A24.3). A range that does not pass the integrity checks is not
// drawn (K-57 item 1).
import {
  loadAyahs,
  loadMarkers,
  TextIntegrityError,
  type PageRange,
  type QuranMarker,
  type SegmentedAyah,
  type SqlExecutor,
} from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';

import { useDatabases } from '@/db/DbGate';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

import type { Surahs } from '../components/page-label';
import { useSurahs } from './useQuranIndex';

export type AyahContent =
  | { readonly state: 'yukleniyor' }
  | { readonly state: 'hata'; readonly retry: () => void }
  | {
      readonly state: 'hazir';
      readonly ayahs: readonly SegmentedAyah[];
      readonly markers: readonly QuranMarker[];
      readonly surahs: Surahs;
    };

/** Ayahs by global order; a page range is one. */
type Range = Pick<PageRange, 'first' | 'last'>;

async function readRange(sql: SqlExecutor, range: Range, version: string) {
  try {
    const [ayahs, markers] = await Promise.all([loadAyahs(sql, range), loadMarkers(sql, range)]);
    return { ayahs, markers };
  } catch (error) {
    // The error names the ayah and the rule, never the text; telemetry drops the message anyway.
    captureError(error, {
      errorKind: error instanceof TextIntegrityError ? 'metin_butunlugu' : 'sayfa_icerigi',
      packId: 'core',
      packVersion: version,
    });
    throw error;
  }
}

/** A range is never empty, so `ayahs` of a ready content has at least one. null while the range is not known. */
export function useAyahs(range: Range | null): AyahContent {
  const { sql, coreVersion } = useDatabases().content;
  const surahs = useSurahs();
  const body = useQuery({
    ...contentQuery,
    queryKey: qk.ayahs(range?.first ?? 0, range?.last ?? 0, coreVersion),
    queryFn: () => readRange(sql, range!, coreVersion),
    enabled: range !== null,
    retry: false,
  });

  if (surahs.isError || body.isError) {
    return {
      state: 'hata',
      retry: () => {
        if (surahs.isError) void surahs.refetch();
        if (body.isError) void body.refetch();
      },
    };
  }
  if (surahs.data === undefined || body.data === undefined) return { state: 'yukleniyor' };
  return { state: 'hazir', surahs: surahs.data, ...body.data };
}
