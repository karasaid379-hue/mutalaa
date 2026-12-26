// The content of one mushaf page from `core` (A24.3): the ayahs of the page map, cut and put into blocks. A page that
// does not pass the integrity checks is not drawn (K-57 item 1).
import {
  buildPageBlocks,
  loadAyahs,
  loadMarkers,
  pageRange,
  TextIntegrityError,
  type AyahAddress,
  type PageBlock,
  type PageRange,
  type SqlExecutor,
} from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';

import { useDatabases } from '@/db/DbGate';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

import type { Surahs } from '../components/page-label';
import { usePageMap, useSurahs } from './useQuranIndex';

export type PageContent =
  | { readonly state: 'yukleniyor' }
  | { readonly state: 'hata'; readonly retry: () => void }
  | {
      readonly state: 'hazir';
      readonly page: number;
      readonly first: AyahAddress;
      readonly last: AyahAddress;
      readonly blocks: readonly PageBlock[];
      readonly surahs: Surahs;
    };

async function readPage(sql: SqlExecutor, range: PageRange, version: string) {
  try {
    const [ayahs, markers] = await Promise.all([loadAyahs(sql, range), loadMarkers(sql, range)]);
    return {
      // loadAyahs gives every ayah of the range, and a range is never empty.
      first: ayahs[0]!.address,
      last: ayahs.at(-1)!.address,
      blocks: buildPageBlocks(ayahs, markers),
    };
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

export function usePageContent(page: number): PageContent {
  const { sql, coreVersion } = useDatabases().content;
  const map = usePageMap();
  const surahs = useSurahs();
  const range = map.data?.state === 'hazir' ? pageRange(map.data.pages, page) : null;
  const body = useQuery({
    ...contentQuery,
    queryKey: qk.page(page, coreVersion),
    queryFn: () => readPage(sql, range!, coreVersion),
    enabled: range !== null,
    retry: false,
  });

  // Also when the map is there and has no range for this page.
  const noPage = map.data !== undefined && range === null;
  if (noPage || map.isError || surahs.isError || body.isError) {
    return {
      state: 'hata',
      retry: () => {
        if (noPage || map.isError) void map.refetch();
        if (surahs.isError) void surahs.refetch();
        if (body.isError) void body.refetch();
      },
    };
  }
  if (surahs.data === undefined || body.data === undefined) return { state: 'yukleniyor' };
  return { state: 'hazir', page, surahs: surahs.data, ...body.data };
}
