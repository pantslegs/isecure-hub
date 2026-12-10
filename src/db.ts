import type { QueryResultRow } from "pg";
import pg from "pg";
export interface Db {
  rows<T extends QueryResultRow = Record<string, any>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}
export type Store = Db & { close(): Promise<void> };
export function postgres(url: string): Store {
  if (
    process.env.NODE_ENV === "production" &&
    new URL(url).searchParams.get("sslmode") !== "verify-full"
  )
    throw Error(
      "Production PostgreSQL requires sslmode=verify-full and a trusted CA.",
    );
  const pool = new pg.Pool({
    connectionString: url,
    max: 12,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  function wrap(conn: pg.Pool | pg.PoolClient): Db {
    return {
      async rows<T extends QueryResultRow>(
        sql: string,
        params: unknown[] = [],
      ) {
        return (await conn.query<T>(sql, params)).rows;
      },
      async tx<T>(fn: (db: Db) => Promise<T>) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await fn(wrap(client));
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }
  return { ...wrap(pool), close: () => pool.end() };
}
export async function audit(
  db: Db,
  actor: string | null,
  action: string,
  target: string | null,
  request: string | null,
) {
  await db.rows(
    "INSERT INTO audit(actor,action,target,request_id) VALUES ($1,$2,$3,$4)",
    [actor, action, target, request],
  );
}
