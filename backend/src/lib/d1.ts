/**
 * Thin helpers over the D1 binding.
 *
 * D1's own API is already small (`prepare().bind().all()/first()/run()`), so
 * these exist for two reasons only: to keep `.bind(...)` from being spelled out
 * at every call site, and to give the services one shared set of column readers.
 *
 * SQLite is dynamically typed and columns are nullable, so every value that
 * comes back is `unknown` as far as TypeScript is concerned. Reading it through
 * `text`/`num`/`bool` is what turns a row into a typed response object -- the
 * same job the explicit field mapping did when these documents came from Mongo.
 */

export type Row = Record<string, unknown>;

export async function selectAll(
  db: D1Database,
  sql: string,
  ...params: unknown[]
): Promise<Row[]> {
  const { results } = await db
    .prepare(sql)
    .bind(...params)
    .all<Row>();
  return results ?? [];
}

export async function selectOne(
  db: D1Database,
  sql: string,
  ...params: unknown[]
): Promise<Row | null> {
  return db
    .prepare(sql)
    .bind(...params)
    .first<Row>();
}

/** Runs a write and reports how many rows it touched. */
export async function run(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const result = await db
    .prepare(sql)
    .bind(...params)
    .run();
  return result.meta.changes ?? 0;
}

/** Prepares a statement for `db.batch(...)`, which runs it inside a transaction. */
export function stmt(db: D1Database, sql: string, ...params: unknown[]): D1PreparedStatement {
  return db.prepare(sql).bind(...params);
}

export function changes(result: D1Result<unknown>): number {
  return result.meta.changes ?? 0;
}

export function rows(result: D1Result<Row>): Row[] {
  return result.results ?? [];
}

// --- column readers -------------------------------------------------------

/** A NOT NULL text column. */
export function text(value: unknown, fallback = ''): string {
  return value === null || value === undefined ? fallback : String(value);
}

/** A nullable text column: SQL NULL stays JSON null. */
export function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export function num(value: unknown, fallback = 0): number {
  return value === null || value === undefined ? fallback : Number(value);
}

export function numOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** SQLite has no boolean type; 0/1 integers stand in for one. */
export function bool(value: unknown): boolean {
  return value === 1 || value === true;
}

/** Reads a JSON-encoded column, treating unparseable content as absent. */
export function jsonOrNull<T>(value: unknown): T | null {
  if (typeof value !== 'string' || value === '') return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}
