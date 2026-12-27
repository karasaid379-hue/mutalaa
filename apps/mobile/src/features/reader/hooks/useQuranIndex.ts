// What the reader needs to know of the whole Quran: the pages, the surahs and the juz. Read once for each `core`.
import {
  loadMarkersOfKind,
  loadPageMap,
  loadSurahs,
  type SqlExecutor,
  type SurahInfo,
} from '@mutalaa/reader-core';
import { useQuery } from '@tanstack/react-query';

import { useDatabases } from '@/db/DbGate';
import { AppError } from '@/lib/errors';
import { contentQuery, qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';

import type { Surahs } from '../components/page-label';

async function fetchPageMap(sql: SqlExecutor, version: string) {
  // K-57 item 4: a problem of data integrity, written to the developer log.
  const report = (state: string, error: unknown) => {
    if (__DEV__) console.warn(`page_map ${state}`);
    captureError(error, { errorKind: 'sayfa_haritasi', packId: 'core', packVersion: version });
  };
  let map;
  try {
    map = await loadPageMap(sql);
  } catch (error) {
    report('okunamadi', error);
    throw error;
  }
  if (map.state !== 'hazir') report(map.state, new AppError('unknown', { cause: map.state }));
  return map;
}

export function usePageMap() {
  const { sql, coreVersion } = useDatabases().content;
  return useQuery({
    ...contentQuery,
    queryKey: qk.pageMap(coreVersion),
    queryFn: () => fetchPageMap(sql, coreVersion),
    retry: false,
  });
}

const byNumber = (rows: SurahInfo[]): Surahs => new Map(rows.map((row) => [row.no, row]));

export function useSurahs() {
  const { sql, coreVersion } = useDatabases().content;
  return useQuery({
    ...contentQuery,
    queryKey: qk.surahs(coreVersion),
    queryFn: () => loadSurahs(sql),
    select: byNumber,
    retry: false,
  });
}

/** The markers that start a juz. */
export function useJuzStarts() {
  const { sql, coreVersion } = useDatabases().content;
  return useQuery({
    ...contentQuery,
    queryKey: qk.juz(coreVersion),
    queryFn: () => loadMarkersOfKind(sql, 'cuz'),
    retry: false,
  });
}
