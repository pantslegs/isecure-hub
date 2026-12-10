import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { user, type Context, type Person } from "./auth.ts";
import { check } from "./rules.ts";
import { audit, type Db } from "./db.ts";
function recent(p: Person) {
  check(
    Date.now() - new Date(p.created_at).getTime() < 900000,
    403,
    "Sign in again to verify this administrative change.",
  );
}
export async function renew(tx: Db) {
  const due =
    await tx.rows(`SELECT e.id,e.person,e.version,r.due_days FROM enrollments e JOIN people p ON p.id=e.person JOIN renewal_rules r ON r.version=e.version JOIN versions v ON v.id=e.version
 JOIN programs pr ON pr.id=v.program WHERE p.active AND NOT pr.archived AND e.completed+make_interval(days=>v.validity)<=now() AND NOT EXISTS (SELECT 1 FROM renewals x WHERE x.previous=e.id)
 ORDER BY e.completed LIMIT 25 FOR UPDATE OF e SKIP LOCKED`);
  for (const e of due) {
    const [n] = await tx.rows(
      "INSERT INTO enrollments(person,version,opens,due) VALUES($1,$2,now(),now()+make_interval(days=>$3)) RETURNING id",
      [e.person, e.version, e.due_days],
    );
    await tx.rows("INSERT INTO renewals VALUES($1,$2)", [e.id, n.id]);
    await audit(tx, null, "training.renew", n.id, null);
  }
}
export function operations(app: FastifyInstance, c: Context) {
  app.post("/api/admin/renewals", async (req) => {
    const p = user(req, "train"),
      v = z
        .object({
          version: z.uuid(),
          due_days: z.number().int().min(1).max(365),
        })
        .strict()
        .parse(req.body);
    return c.db.tx(async (tx) => {
      const [version] = await tx.rows(
        "SELECT validity FROM versions v JOIN programs p ON v.program=p.id WHERE v.id=$1 AND NOT p.archived",
        [v.version],
      );
      check(
        version?.validity,
        400,
        "Set a validity period when creating the course version.",
      );
      await tx.rows(
        "INSERT INTO renewal_rules VALUES($1,$2) ON CONFLICT(version) DO UPDATE SET due_days=excluded.due_days",
        [v.version, v.due_days],
      );
      await audit(tx, p.id, "renewal.configure", v.version, req.id);
      return { ok: true };
    });
  });
  app.post("/api/admin/people", async (req) => {
    const p = user(req, "roster");
    recent(p);
    const v = z
      .object({
        oid: z.uuid(),
        email: z.union([z.email().max(254), z.literal("")]).optional(),
        name: z.string().trim().min(1).max(160),
        department: z.uuid(),
      })
      .strict()
      .parse(req.body);
    return c.db.tx(async (tx) => {
      const added = await tx.rows(
        "INSERT INTO people(oid,name,department,corporate_email) VALUES($1,$2,$3,$4) ON CONFLICT(oid) DO NOTHING RETURNING id",
        [v.oid, v.name, v.department, v.email || null],
      );
      check(
        added.length,
        409,
        "This tenant object ID is already on the roster.",
      );
      await audit(tx, p.id, "roster.create", added[0].id, req.id);
      return added[0];
    });
  });
  app.post("/api/admin/department", async (req) => {
    const p = user(req, "roster"),
      v = z
        .object({ name: z.string().trim().min(1).max(100) })
        .strict()
        .parse(req.body);
    return c.db.tx(async (tx) => {
      const [d] = await tx.rows(
        "INSERT INTO departments(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id",
        [v.name],
      );
      await audit(tx, p.id, "department.save", d.id, req.id);
      return d;
    });
  });
  app.post("/api/admin/people/:id/status", async (req) => {
    const p = user(req, "roster");
    recent(p);
    const { id } = z.object({ id: z.uuid() }).parse(req.params),
      { active } = z.object({ active: z.boolean() }).strict().parse(req.body);
    check(id !== p.id, 403, "Self-service status changes are unavailable.");
    return c.db.tx(async (tx) => {
      const row = await tx.rows(
        "UPDATE people SET active=$2 WHERE id=$1 RETURNING id",
        [id, active],
      );
      check(row.length, 404, "Employee unavailable.");
      await tx.rows("DELETE FROM sessions WHERE person=$1", [id]);
      await audit(
        tx,
        p.id,
        active ? "roster.activate" : "roster.deactivate",
        id,
        req.id,
      );
      return { ok: true };
    });
  });
  app.post("/api/admin/people/:id/roles", async (req) => {
    const p = user(req, "settings");
    recent(p);
    const { id } = z.object({ id: z.uuid() }).parse(req.params),
      v = z
        .object({
          roles: z.array(z.enum(["admin", "auditor"])).max(5),
          approval: z.string().trim().min(3).max(100),
        })
        .strict()
        .parse(req.body);
    check(
      id !== p.id,
      403,
      "A separate system administrator must change your privileges.",
    );
    return c.db.tx(async (tx) => {
      const [u] = await tx.rows(
        "SELECT id FROM people WHERE id=$1 AND active FOR UPDATE",
        [id],
      );
      check(u, 404, "Active roster member required.");
      await tx.rows("DELETE FROM grants WHERE person=$1", [id]);
      for (const role of new Set(v.roles))
        await tx.rows("INSERT INTO grants VALUES($1,$2)", [id, role]);
      await tx.rows("DELETE FROM sessions WHERE person=$1", [id]);
      await audit(
        tx,
        p.id,
        "roles.replace",
        JSON.stringify({ person: id, roles: v.roles, approval: v.approval }),
        req.id,
      );
      return { ok: true };
    });
  });
}
