/**
 * The one interface the store talks to. Android and web use expo-sqlite (expo-driver.ts);
 * tests use Node's built-in SQLite (src/store/__tests__/node-driver.ts).
 */
export type SqlValue = string | number | null;

export interface SqlDriver {
  /** Runs one or more statements without parameters (schema changes only). */
  exec(sql: string): Promise<void>;
  /** Runs one statement with positional parameters. */
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Runs fn inside one transaction; rolls back when fn throws. */
  transaction(fn: () => Promise<void>): Promise<void>;
}
