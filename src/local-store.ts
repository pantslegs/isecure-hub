import { PGlite } from "@electric-sql/pglite";
import type { Db, Store } from "./db.ts";
export async function embedded(path?: string): Promise<Store> {
  if (process.env.NODE_ENV === "production")
    throw Error("Local database forbidden in production");
  const engine = new PGlite(path);
  type Executor = Pick<PGlite, "query">;
  const wrap = (conn: Executor): Db => ({
    async rows<T extends Record<string, any>>(
      text: string,
      args: unknown[] = [],
    ) {
      return (await conn.query<T>(text, args)).rows;
    },
    tx: (fn) => engine.transaction((t) => fn(wrap(t))),
  });
  return { ...wrap(engine), close: () => engine.close() };
}
