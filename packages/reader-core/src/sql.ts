// Content queries run on whatever SQLite the platform has (expo-sqlite, node:sqlite, a server); the caller passes it in.
// Queries are parameterised SQL. A schema name cannot be a parameter: it comes from the alias that ContentDb gives.

export type SqlValue = string | number | null | Uint8Array;

export interface SqlExecutor {
  /** Every row of the query, as objects keyed by column name. */
  all<Row extends object>(sql: string, params?: readonly SqlValue[]): Promise<Row[]>;
  /** The first row, or null. */
  get<Row extends object>(sql: string, params?: readonly SqlValue[]): Promise<Row | null>;
}
