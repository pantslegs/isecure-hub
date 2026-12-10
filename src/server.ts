import { resolve } from "node:path";
import { objectsFromEnvironment } from "./media.ts";
import { postgres } from "./db.ts";
import { entra, type Context } from "./auth.ts";
import { appFor } from "./app.ts";
if (process.env.NODE_ENV !== "production")
  throw Error("Use the development entry point for local testing.");
const origin = new URL(process.env.APP_ORIGIN ?? "");
if (origin.protocol !== "https:" || origin.href !== origin.origin + "/")
  throw Error("APP_ORIGIN must be an HTTPS origin.");
if (
  !process.env.DATABASE_URL ||
  (!process.env.MEDIA_ROOT && !process.env.S3_BUCKET)
)
  throw Error("Configure the database and private media root.");
const db = postgres(process.env.DATABASE_URL);
const c: Context = {
  db,
  origin: origin.origin,
  production: true,
  local: false,
  objects: objectsFromEnvironment(),
  media: resolve(process.env.MEDIA_ROOT ?? "private-media"),
  hosts: (process.env.APPROVED_LINK_HOSTS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};
const app = await appFor(c);
entra(app, c);
await app.listen({ host: "0.0.0.0", port: Number(process.env.PORT ?? 3000) });
process.once("SIGTERM", async () => {
  await app.close();
  await db.close();
});
