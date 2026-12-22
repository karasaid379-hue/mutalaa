// The logic of the native module checks of the developer screen (A21.3). The modules are passed in, so the logic
// is tested with fakes; a check never throws.

export interface CheckResult {
  status: 'tamam' | 'hata';
  /** Technical detail for the developer: a version, a value or an error message. */
  detail?: string;
}

function failed(error: unknown): CheckResult {
  return { status: 'hata', detail: error instanceof Error ? error.message : String(error) };
}

export interface CheckedStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): boolean;
}

/** Write, read, delete. The memory fallback of lib/kv.ts is a failure: MMKV did not open. */
export function checkKv(store: CheckedStore, durum: 'tamam' | 'hata', key: string): CheckResult {
  if (durum === 'hata') return { status: 'hata', detail: 'kvDurumu: hata' };
  const value = 'deneme';
  try {
    store.set(key, value);
    const read = store.getString(key);
    store.remove(key);
    if (read !== value) return { status: 'hata', detail: 'read' };
    if (store.getString(key) !== undefined) return { status: 'hata', detail: 'remove' };
    return { status: 'tamam' };
  } catch (error) {
    return failed(error);
  }
}

export interface CheckedDatabase {
  execAsync(source: string): Promise<void>;
  getFirstAsync<T>(source: string, ...params: string[]): Promise<T | null>;
  closeAsync(): Promise<void>;
}

/** Opens a database, reads the SQLite version and runs one FTS5 query. */
export async function checkSqlite(open: () => Promise<CheckedDatabase>): Promise<CheckResult> {
  try {
    const database = await open();
    try {
      const version = await database.getFirstAsync<{ surum: string }>(
        'SELECT sqlite_version() AS surum',
      );
      await database.execAsync(
        "CREATE VIRTUAL TABLE temp.deneme USING fts5(metin); INSERT INTO temp.deneme VALUES ('deneme kaydi');",
      );
      const found = await database.getFirstAsync<{ adet: number }>(
        'SELECT count(*) AS adet FROM temp.deneme WHERE deneme MATCH ?',
        'deneme',
      );
      if (found?.adet !== 1) return { status: 'hata', detail: 'FTS5' };
      return { status: 'tamam', detail: `SQLite ${version?.surum ?? '?'}, FTS5` };
    } finally {
      await database.closeAsync();
    }
  } catch (error) {
    return failed(error);
  }
}

/** The module loads and has the named export. */
export function checkModule(load: () => unknown, member: string): CheckResult {
  try {
    const loaded = load() as Record<string, unknown> | null | undefined;
    return loaded?.[member] == null ? { status: 'hata', detail: member } : { status: 'tamam' };
  } catch (error) {
    return failed(error);
  }
}

export interface UpdatesValues {
  runtimeVersion: string | null;
  channel: string | null;
}

/** An empty channel is expected in a development build (`developmentClient` ignores the channel). */
export function checkUpdates(load: () => UpdatesValues, emptyText: string): CheckResult {
  try {
    const { runtimeVersion, channel } = load();
    return {
      status: 'tamam',
      detail: `runtimeVersion: ${runtimeVersion || emptyText}, channel: ${channel || emptyText}`,
    };
  } catch (error) {
    return failed(error);
  }
}

/** NativeWind is applied when the view measures what its class names say. */
export function checkStyledSize(width: number, height: number, expected: number): CheckResult {
  const matches = Math.round(width) === expected && Math.round(height) === expected;
  return {
    status: matches ? 'tamam' : 'hata',
    detail: `${Math.round(width)} x ${Math.round(height)}`,
  };
}
