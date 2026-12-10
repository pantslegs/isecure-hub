import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { postgres, type Db } from "./db.ts";
export async function migrate(db: Db) {
  await db.tx(async (tx) => {
    await tx.rows("SELECT pg_advisory_xact_lock(420017)");
    await tx.rows(
      "CREATE TABLE IF NOT EXISTS schema_history (name text PRIMARY KEY, applied timestamptz DEFAULT now())",
    );
    for (const name of (await readdir("migrations"))
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      if (
        (await tx.rows("SELECT name FROM schema_history WHERE name=$1", [name]))
          .length
      )
        continue;
      const sql = await readFile("migrations/" + name, "utf8");
      // Migrations use one top-level command per line, including function bodies.
      for (const line of sql.split(/\r?\n/).filter((s) => s.trim()))
        await tx.rows(line);
      await tx.rows("INSERT INTO schema_history(name) VALUES($1)", [name]);
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL for migration");
  const db = postgres(process.env.DATABASE_URL);
  try {
    await migrate(db);
  } finally {
    await db.close();
  }
}
