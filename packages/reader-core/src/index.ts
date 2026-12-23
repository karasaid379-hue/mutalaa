export const packageName = '@mutalaa/reader-core' as const;

export type { SqlExecutor, SqlValue } from './sql.js';
export { formatHlc, HlcError, nodeOfDevice, parseHlc, recv, tick } from './sync/hlc.js';
export type { Hlc } from './sync/hlc.js';
