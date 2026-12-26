// The content of one mushaf page (A24.3): the ayahs of the page map, cut and put into blocks.
import { buildPageBlocks, pageRange, type AyahAddress, type PageBlock } from '@mutalaa/reader-core';
import { useMemo } from 'react';

import type { Surahs } from '../components/page-label';
import { useAyahs, type AyahContent } from './useAyahs';
import { usePageMap } from './useQuranIndex';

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

/** The page of a ready content; the other states pass through. */
export function useBlocks(page: number, content: AyahContent): PageContent {
  const ayahs = content.state === 'hazir' ? content.ayahs : undefined;
  const markers = content.state === 'hazir' ? content.markers : undefined;
  const blocks = useMemo(
    () => (ayahs && markers ? buildPageBlocks(ayahs, markers) : undefined),
    [ayahs, markers],
  );
  if (content.state !== 'hazir') return content;
  return {
    state: 'hazir',
    page,
    first: content.ayahs[0]!.address,
    last: content.ayahs.at(-1)!.address,
    blocks: blocks!,
    surahs: content.surahs,
  };
}

export function usePageContent(page: number): PageContent {
  const map = usePageMap();
  const range = map.data?.state === 'hazir' ? pageRange(map.data.pages, page) : null;
  const content = useAyahs(range);
  const drawn = useBlocks(page, content);

  // Also when the map is there and has no range for this page.
  const noPage = map.data !== undefined && range === null;
  if (noPage || map.isError) {
    return {
      state: 'hata',
      retry: () => {
        void map.refetch();
        if (content.state === 'hata') content.retry();
      },
    };
  }
  return drawn;
}
