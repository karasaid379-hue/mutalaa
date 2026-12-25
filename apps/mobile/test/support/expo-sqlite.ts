// expo-sqlite on node:sqlite, with only the parts that the data layer and Drizzle use. It runs the real SQL, but it is
// not the SQLite build of the device: ATTACH, query_only and FTS5 on a phone are checked by İ-32.
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';

type Params = readonly unknown[];

const bind = (params: Params): SQLInputValue[] =>
  params.map((value) => {
    if (typeof value === 'boolean') return value ? 1 : 0;
    // A device path starts with '/'; the same address on Windows is '/C:/...'.
    if (typeof value === 'string' && /^\/[A-Za-z]:\//.test(value)) return value.slice(1);
    return value as SQLInputValue;
  });

/** The calls take their parameters as one array or one by one. */
const spread = (params: Params): Params =>
  params.length === 1 && Array.isArray(params[0]) ? (params[0] as Params) : params;

class Statement {
  readonly #statement: StatementSync;

  constructor(statement: StatementSync) {
    this.#statement = statement;
  }

  executeSync(...given: Params) {
    return this.#execute(bind(spread(given)), false);
  }

  executeForRawResultSync(...given: Params) {
    return this.#execute(bind(spread(given)), true);
  }

  finalizeSync(): void {}

  #execute(params: SQLInputValue[], raw: boolean) {
    this.#statement.setReturnArrays(raw);
    if (this.#statement.columns().length === 0) {
      const { changes, lastInsertRowid } = this.#statement.run(...params);
      return {
        changes: Number(changes),
        lastInsertRowId: Number(lastInsertRowid),
        getAllSync: () => [],
        getFirstSync: () => null,
      };
    }
    const rows = this.#statement.all(...params);
    return {
      changes: 0,
      lastInsertRowId: 0,
      getAllSync: () => rows,
      getFirstSync: () => rows[0] ?? null,
    };
  }
}

const open: string[] = [];

/** Paths of the connections that nobody has closed. */
export const openConnections = (): string[] => [...open];

export class SQLiteDatabase {
  readonly databasePath: string;
  readonly #db: DatabaseSync;

  constructor(path: string) {
    this.databasePath = path;
    this.#db = new DatabaseSync(path);
    open.push(path);
  }

  execSync(source: string): void {
    this.#db.exec(source);
  }

  prepareSync(source: string): Statement {
    return new Statement(this.#db.prepare(source));
  }

  closeSync(): void {
    this.#db.close();
    open.splice(open.indexOf(this.databasePath), 1);
  }

  async execAsync(source: string): Promise<void> {
    this.execSync(source);
  }

  async runAsync(source: string, ...params: Params) {
    return this.prepareSync(source).executeSync(...params);
  }

  async getAllAsync(source: string, ...params: Params) {
    return this.prepareSync(source)
      .executeSync(...params)
      .getAllSync();
  }

  async getFirstAsync(source: string, ...params: Params) {
    return this.prepareSync(source)
      .executeSync(...params)
      .getFirstSync();
  }

  async closeAsync(): Promise<void> {
    this.closeSync();
  }
}

export function openDatabaseSync(name: string, _options: unknown, directory: string) {
  return new SQLiteDatabase(join(bind([directory])[0] as string, name));
}

export async function openDatabaseAsync(name: string, options: unknown, directory: string) {
  return openDatabaseSync(name, options, directory);
}
