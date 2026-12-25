// Pack visibility and build type check (Mobil mimari 10; Yayin sureci 4.3, P-12). The approval state of a unit is not
// checked here: the Publisher applies it when the pack is made.
import type { Flavor } from '@/lib/env';

/** The only `test-` sources that an internal build may open: the end-to-end fixtures. */
const INTERNAL_FIXTURES: ReadonlySet<string> = new Set(['test-kucuk', 'test-ses']);

/** The metadata of the pack file itself: `pack_meta.flavor` and `pack_source`. */
export interface PackOrigin {
  flavor: string;
  source_ids: readonly string[];
}

export function isPackVisible(pack: PackOrigin, flavor: Flavor): boolean {
  if (pack.flavor !== flavor) return false;
  if (flavor === 'dev') return true;
  return pack.source_ids.every(
    (id) => !id.startsWith('test-') || (flavor === 'internal' && INTERNAL_FIXTURES.has(id)),
  );
}
