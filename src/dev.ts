import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { z } from "zod";
import { appFor } from "./app.ts";
import { objectsFromEnvironment } from "./media.ts";
import { embedded } from "./local-store.ts";
import { postgres } from "./db.ts";
import { migrate } from "./migrate.ts";
import { demoIds, seed } from "./seed.ts";
import { session, type Context } from "./auth.ts";
import { check } from "./rules.ts";
import { schedule } from "./worker.ts";
if (process.env.NODE_ENV === "production")
  throw Error("Development entry forbidden in production.");
process.env.NODE_ENV = "development";
const port = Number(process.env.PORT ?? 3000),
  origin = new URL(process.env.APP_ORIGIN ?? "http://127.0.0.1:" + port);
if (
  !["localhost", "127.0.0.1"].includes(origin.hostname) ||
  origin.protocol !== "http:"
)
  throw Error("Development requires an HTTP loopback origin.");
const localDir = resolve(process.env.LOCAL_DATA_DIR ?? ".state");
await mkdir(localDir, { recursive: true });
const db = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL)
  : await embedded(resolve(localDir, "postgres"));
await migrate(db);
await seed(db);
const c: Context = {
  db,
  origin: origin.origin,
  objects: objectsFromEnvironment(),
  media: resolve("sample"),
  production: false,
  local: true,
  hosts: (process.env.APPROVED_LINK_HOSTS ?? "").split(",").filter(Boolean),
};
const app = await appFor(c);
app.post("/auth/demo", async (req, rep) => {
  check(
    req.headers.host === origin.host,
    403,
    "Use the configured loopback address.",
  );
  const { account } = z
    .object({
      account: z.enum([
        "employee",
        "trainer",
        "reviewer",
        "editor",
        "system",
        "bianca",
      ]),
    })
    .strict()
    .parse(req.body);
  await session(c, demoIds[account], rep, req.id);
  return { ok: true };
});
const timer = schedule(db);
await app.listen({
  host: process.env.DEV_CONTAINER === "1" ? "0.0.0.0" : "127.0.0.1",
  port,
});
console.log("iSecure Hub development workspace " + origin.origin);
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  app.server.closeAllConnections();
  await app.close();
  await db.close();
};
const terminate = () => {
  const deadline = setTimeout(() => process.exit(0), 2000);
  void stop().then(
    () => {
      clearTimeout(deadline);
      process.exit(0);
    },
    () => {
      clearTimeout(deadline);
      process.exit(1);
    },
  );
};
process.once("SIGTERM", terminate);
process.once("SIGINT", terminate);
