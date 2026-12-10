import { pathToFileURL } from "node:url";
import { audit, postgres, type Db } from "./db.ts";
import { renew } from "./operations.ts";
import { publish } from "./content.ts";
export async function tick(db: Db) {
  await db.tx(async (tx) => {
    const jobs = await tx.rows(
      "SELECT id,publication FROM jobs WHERE finished IS NULL AND run_at<=now() ORDER BY run_at LIMIT 20 FOR UPDATE SKIP LOCKED",
    );
    for (const j of jobs) {
      await publish(tx, j.publication);
      await tx.rows("UPDATE jobs SET finished=now() WHERE id=$1", [j.id]);
      await audit(tx, null, "schedule.process", j.publication, null);
    }
    await renew(tx);
    await tx.rows(
      "INSERT INTO worker_state VALUES('scheduler',now()) ON CONFLICT(name) DO UPDATE SET last_success=now()",
    );
    await tx.rows("DELETE FROM auth_flows WHERE expires<=now()");
    await tx.rows("DELETE FROM sessions WHERE expires<=now()");
    await tx.rows("DELETE FROM limits WHERE until_at<now()");
  });
}
export function schedule(db: Db) {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await tick(db);
    } catch {
      console.error(JSON.stringify({ event: "worker.failed" }));
    } finally {
      busy = false;
    }
  }, 10000);
  timer.unref();
  return timer;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
  const db = postgres(process.env.DATABASE_URL);
  const timer = schedule(db);
  timer.ref();
  await tick(db);
  process.once("SIGTERM", async () => {
    clearInterval(timer);
    await db.close();
  });
}
