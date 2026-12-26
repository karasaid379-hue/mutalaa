// The units of the pager of the ayah by ayah form while there is no page map (K-57 item 4): each surah cut into groups
// of a few ayahs. The shape is that of a page, so the pager, the position and the content read them like pages.
import { ayahCount, ayahIndex } from '@mutalaa/anchors';
import type { PageRange } from './page-map.js';

export const GROUP_AYAHS = 20;
const SURAHS = 114;

/** The groups in order, numbered from 1; none crosses a surah. */
export function ayahGroups(size: number = GROUP_AYAHS): readonly PageRange[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('size out of range');
  const groups: PageRange[] = [];
  for (let sure = 1; sure <= SURAHS; sure++) {
    const count = ayahCount(sure);
    const start = ayahIndex(sure, 1);
    for (let from = 0; from < count; from += size) {
      const last = start + Math.min(from + size, count) - 1;
      groups.push({ page: groups.length + 1, first: start + from, last });
    }
  }
  return groups;
}
