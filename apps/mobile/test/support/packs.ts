// Synthetic packs for the Jest tests; the builder is shared with the placeholder core.
import { dirname } from 'node:path';
import { buildSyntheticPack, type PackOptions } from '../../scripts/lib/synthetic-pack';

export type { PackOptions } from '../../scripts/lib/synthetic-pack';

const DDL_DIR = dirname(require.resolve('@mutalaa/content-schema/sql/paketler.json'));

export const buildPack = (path: string, options?: PackOptions) =>
  buildSyntheticPack(DDL_DIR, path, options);
