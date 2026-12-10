import { z } from "zod";
import { summaries, engagement } from "./metrics.ts";
import { privateFile } from "./media.ts";
import type { FastifyInstance } from "fastify";
import { audit, type Db } from "./db.ts";
import { user, type Context } from "./auth.ts";
import { check, allowed, safeLink, csvCell } from "./rules.ts";
import { courseInput, createVersion } from "./curriculum.ts";
export const filters = z
  .object({
    department: z.uuid().optional(),
    version: z.uuid().optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    status: z
      .enum(["Completed", "Overdue", "In progress", "Not started"])
      .optional(),
  })
  .strict();
export async function report(db: Db, f: z.infer<typeof filters>) {
  const params = [
    f.department ?? null,
    f.version ?? null,
    f.from ?? null,
    f.to ?? null,
    f.status ?? null,
  ];
  const rows = await db.rows(
    `WITH records AS (SELECT e.id,e.person,(e.completed+make_interval(days=>v.validity)<now()) expired,(SELECT score FROM attempts WHERE enrollment=e.id AND scope='final' AND passed LIMIT 1) passing_score,u.name employee,d.name department,p.kind,v.title,v.revision,e.assigned,e.due,e.started,e.completed,
    CASE WHEN e.completed IS NOT NULL THEN 'Completed' WHEN e.due<now() THEN 'Overdue' WHEN e.started IS NOT NULL THEN 'In progress' ELSE 'Not started' END status,
    (SELECT score FROM attempts WHERE enrollment=e.id AND scope='final' AND submitted IS NOT NULL ORDER BY submitted LIMIT 1) first_score,
    (SELECT max(score) FROM attempts WHERE enrollment=e.id AND scope='final') best_score
    FROM enrollments e JOIN people u ON u.id=e.person LEFT JOIN departments d ON d.id=u.department JOIN versions v ON v.id=e.version JOIN programs p ON p.id=v.program
    WHERE u.active AND ($1::uuid IS NULL OR u.department=$1) AND ($2::uuid IS NULL OR v.id=$2) AND ($3::date IS NULL OR e.assigned>=($3::date::timestamp AT TIME ZONE 'Asia/Manila')) AND ($4::date IS NULL OR e.assigned<(($4::date+1)::timestamp AT TIME ZONE 'Asia/Manila')))
    SELECT * FROM records WHERE ($5::text IS NULL OR status=$5) ORDER BY employee,title,assigned`,
    params,
  );
  const [eligible] = await db.rows(
    "SELECT count(*)::int n FROM people WHERE active AND ($1::uuid IS NULL OR department=$1)",
    [params[0]],
  );
  return {
    metrics: {
      ...summaries(rows),
      ...(await engagement(
        db,
        rows.map((r) => r.id),
      )),
    },
    rows,
    eligible: eligible.n,
    assigned: rows.length,
    completed: rows.filter((r) => r.completed).length,
    overdue: rows.filter((r) => r.status === "Overdue").length,
    generated: new Date().toISOString(),
    filters: f,
  };
}
export function administration(app: FastifyInstance, c: Context) {
  app.get("/api/admin", async (req) => {
    const p = user(req);
    check(p.roles.length, 403, "Administration requires an authorized role.");
    const has = (r: Parameters<typeof allowed>[1]) => allowed(p.roles, r);
    return {
      departments: await c.db.rows(
        "SELECT id,name FROM departments ORDER BY name",
      ),
      publications: has("author")
        ? await c.db.rows(
            "SELECT * FROM publications WHERE kind<>'policy' OR $1 ORDER BY title,revision DESC",
            [has("publish")],
          )
        : [],
      versions:
        has("train") || has("report")
          ? await c.db.rows(
              "SELECT v.*,p.kind FROM versions v JOIN programs p ON p.id=v.program ORDER BY title,revision DESC",
            )
          : [],
      people:
        has("train") || has("roster") || has("settings")
          ? await c.db.rows(
              "SELECT id,name,department,active,ARRAY(SELECT role FROM grants WHERE person=people.id AND $1) roles FROM people ORDER BY name",
              [has("settings")],
            )
          : [],
      audit: has("audit")
        ? await c.db.rows(
            "SELECT a.id,a.at,a.action,a.target,p.name actor FROM audit a LEFT JOIN people p ON p.id=a.actor ORDER BY a.id DESC LIMIT 150",
          )
        : [],
      media: has("train")
        ? await c.db.rows(
            "SELECT asset,title,seconds FROM media_assets ORDER BY created DESC",
          )
        : [],
      uploads: !!c.objects && !!process.env.CLAMD_SOCKET,
      hosts: has("settings") ? c.hosts : [],
    };
  });
  app.get("/api/admin/report", async (req) => {
    user(req, "report");
    return report(c.db, filters.parse(req.query));
  });
  app.get("/api/admin/report.csv", async (req, rep) => {
    const p = user(req, "report"),
      f = filters.parse(req.query);
    const csv = await c.db.tx(async (tx) => {
      const data = await report(tx, f),
        keys = [
          "employee",
          "department",
          "kind",
          "title",
          "revision",
          "assigned",
          "due",
          "status",
          "first_score",
          "best_score",
        ];
      const rows: unknown[][] = [
        ["iSecure Hub assignment report", data.generated],
        ["Filter", JSON.stringify(f)],
        [
          "Population",
          "Active roster members with matching assignments. One row per assignment. Dates filter assignment date in Asia/Manila.",
        ],
        keys,
        ...data.rows.map((r) =>
          keys.map((k) => (r[k] instanceof Date ? r[k].toISOString() : r[k])),
        ),
      ];
      await audit(tx, p.id, "report.export.csv", JSON.stringify(f), req.id);
      return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
    });
    return rep
      .type("text/csv; charset=utf-8")
      .header(
        "Content-Disposition",
        'attachment; filename="isecure-assignments.csv"',
      )
      .send("\uFEFF" + csv);
  });
  app.post("/api/admin/versions", async (req) => {
    const p = user(req, "train"),
      v = courseInput.parse(req.body);
    for (const m of v.modules)
      for (const l of m.lessons) {
        if (c.objects) {
          const [asset] = await c.db.rows(
            "SELECT seconds FROM media_assets WHERE asset=$1",
            [l.asset],
          );
          check(
            asset && asset.seconds === l.seconds,
            400,
            "Choose a scanned asset with its registered duration.",
          );
        }
        for (const name of [l.asset, l.asset.replace(/\.[^.]+$/, ".vtt")])
          await privateFile(c, name).catch(() =>
            check(
              false,
              400,
              "Approved media and captions must exist in the private media library.",
            ),
          );
      }
    return c.db.tx(async (tx) => {
      const version = await createVersion(tx, v);
      await audit(tx, p.id, "training.version", version.id, req.id);
      return version;
    });
  });
  app.post("/api/admin/assign", async (req) => {
    const p = user(req, "train");
    const v = z
      .object({
        person: z.uuid().optional(),
        department: z.uuid().optional(),
        version: z.uuid(),
        opens: z.iso.datetime(),
        due: z.iso.datetime(),
        closes: z.iso.datetime().optional(),
      })
      .strict()
      .parse(req.body);
    check(
      Boolean(v.person) !== Boolean(v.department) &&
        Date.parse(v.due) >= Date.parse(v.opens) &&
        (!v.closes || Date.parse(v.closes) > Date.parse(v.opens)),
      400,
      "Choose one employee or department and a valid date range.",
    );
    return c.db.tx(async (tx) => {
      const list = await tx.rows(
        `INSERT INTO enrollments(person,version,opens,due,closes) SELECT id,$3,$4,$5,$6 FROM people WHERE active AND (id=$1 OR department=$2) ON CONFLICT DO NOTHING RETURNING id`,
        [
          v.person ?? null,
          v.department ?? null,
          v.version,
          v.opens,
          v.due,
          v.closes ?? null,
        ],
      );
      await audit(tx, p.id, "training.assign", v.version, req.id);
      return { count: list.length };
    });
  });
  app.post("/api/admin/lighthouse", async (req) => {
    const p = user(req, "settings");
    check(
      Date.now() - new Date(p.created_at).getTime() < 900000,
      403,
      "Sign out and sign in again before changing this setting.",
    );
    const { url } = z
      .object({ url: z.string().max(2000) })
      .strict()
      .parse(req.body);
    const value = safeLink(url, c.hosts);
    return c.db.tx(async (tx) => {
      await tx.rows(
        "INSERT INTO settings VALUES('lighthouse',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        [value],
      );
      await audit(tx, p.id, "settings.lighthouse", "lighthouse", req.id);
      return { ok: true };
    });
  });
}
