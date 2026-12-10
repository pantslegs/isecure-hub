import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { user, type Context } from "./auth.ts";
import { audit, type Db } from "./db.ts";
import { check } from "./rules.ts";
export const defaults = z
  .object({
    pass: z.number().int().min(1).max(100),
    watch: z.number().int().min(1).max(100),
    tries: z.number().int().min(1).max(100),
    review: z.enum(["independent", "single-admin"]),
    brand: z.string().trim().min(2).max(80),
  })
  .strict();
export async function preferences(db: Db) {
  const [r] = await db.rows("SELECT value FROM settings WHERE key='defaults'");
  return r
    ? defaults.parse(JSON.parse(r.value))
    : {
        pass: 80,
        watch: 90,
        tries: 6,
        review: "single-admin",
        brand: "iSupport Worldwide",
      };
}
export function settingsDefaults(app: FastifyInstance, c: Context) {
  app.get("/api/admin/defaults", async (req) => {
    user(req, "settings");
    return preferences(c.db);
  });
  app.post("/api/admin/defaults", async (req) => {
    const p = user(req, "settings");
    check(
      Date.now() - new Date(p.created_at).getTime() < 900000,
      403,
      "Sign in again to change organizational defaults.",
    );
    const v = defaults.parse(req.body);
    return c.db.tx(async (tx) => {
      await tx.rows(
        "INSERT INTO settings VALUES('defaults',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        [JSON.stringify(v)],
      );
      await audit(tx, p.id, "settings.defaults", JSON.stringify(v), req.id);
      return v;
    });
  });
}
