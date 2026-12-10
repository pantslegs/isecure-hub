import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { audit, type Db } from "./db.ts";
import { user, type Context } from "./auth.ts";
import { allowed, check, safeLink } from "./rules.ts";
import { preferences } from "./defaults.ts";
import { assignedSQL } from "./learning.ts";
export const visible =
  "status='Published' AND publish_at<=now() AND (expires IS NULL OR expires>now()) AND (department IS NULL OR department=$1)";
export const publication = z
  .object({
    kind: z.enum(["article", "announcement", "policy", "tip"]),
    title: z.string().trim().min(3).max(180),
    summary: z.string().trim().max(600).default(""),
    body: z.string().trim().min(3).max(40000),
    category: z.string().trim().min(1).max(80),
    owner_name: z.string().trim().min(1).max(100),
    classification: z
      .enum(["Internal", "Public", "Restricted", "Confidential"])
      .default("Internal"),
    department: z.uuid().nullable().default(null),
    reference: z.string().max(2000).nullable().default(null),
    needs_ack: z.boolean().default(false),
    pinned: z.boolean().default(false),
    expires: z.iso.datetime().nullable().default(null),
    previous: z.uuid().optional(),
    image: z.uuid().nullable().default(null),
  })
  .strict();
const draft = publication.extend({
  title: z.string().trim().max(180).default(""),
  summary: z.string().trim().max(600).default(""),
  body: z.string().trim().max(40000).default(""),
  owner_name: z.string().trim().max(100).default(""),
  category: z.string().trim().max(80).default(""),
  id: z.uuid().optional(),
  edit_version: z.number().int().positive().optional(),
});
export async function publish(tx: Db, id: string) {
  const [p] = await tx.rows(
    "SELECT family,revision FROM publications WHERE id=$1 AND status IN ('Scheduled','Approved') FOR UPDATE",
    [id],
  );
  if (!p) return;
  await tx.rows("SELECT pg_advisory_xact_lock(hashtext($1))", [p.family]);
  const [newer] = await tx.rows(
    "SELECT id FROM publications WHERE family=$1 AND revision>$2 AND status IN ('Published','Archived')",
    [p.family, p.revision],
  );
  if (newer) {
    await tx.rows("UPDATE publications SET status='Archived' WHERE id=$1", [
      id,
    ]);
    return;
  }
  await tx.rows(
    "UPDATE publications SET status='Archived' WHERE family=$1 AND status='Published'",
    [p.family],
  );
  await tx.rows(
    "UPDATE publications SET status='Published',publish_at=coalesce(publish_at,now()) WHERE id=$1",
    [id],
  );
}
export function content(app: FastifyInstance, c: Context) {
  app.get("/api/home", async (req) => {
    const p = user(req);
    const docs = await c.db.rows(
      `SELECT id,image,kind,title,summary,category,owner_name,revision,classification,publish_at,pinned,needs_ack,
      EXISTS(SELECT 1 FROM acknowledgments a WHERE a.publication=publications.id AND a.person=$2) acknowledged FROM publications WHERE ${visible} ORDER BY pinned DESC,publish_at DESC,title`,
      [p.department, p.id],
    );
    const enrollments = await c.db.rows(
      assignedSQL + " WHERE e.person=$1 AND e.opens<=now() ORDER BY e.due",
      [p.id],
    );
    const certificates = await c.db.rows(
      "SELECT c.* FROM certificates c JOIN enrollments e ON e.id=c.enrollment WHERE e.person=$1 ORDER BY issued DESC",
      [p.id],
    );
    const [link] = await c.db.rows(
      "SELECT value FROM settings WHERE key='lighthouse'",
    );
    return {
      person: {
        id: p.id,
        name: p.name,
        roles: p.roles,
        ...(
          await c.db.rows(
            "SELECT d.name department,u.corporate_email email FROM people u LEFT JOIN departments d ON d.id=u.department WHERE u.id=$1",
            [p.id],
          )
        )[0],
      },
      brand: (await preferences(c.db)).brand,
      local: c.local,
      enrollments,
      docs,
      certificates,
      lighthouse: link ? safeLink(link.value, c.hosts) : null,
    };
  });
  app.get("/api/content/:id", async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const p = user(req);
    const [doc] = await c.db.rows(
      `SELECT id,image,title,summary,body,kind,category,owner_name,reference,classification,revision,publish_at,needs_ack,
    EXISTS(SELECT 1 FROM acknowledgments WHERE publication=$2 AND person=$3) acknowledged FROM publications WHERE ${visible} AND id=$2`,
      [p.department, id, p.id],
    );
    check(doc, 404, "This publication is unavailable.");
    if (doc.reference) doc.reference = safeLink(doc.reference, c.hosts);
    return doc;
  });
  app.post("/api/content/:id/acknowledge", async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const p = user(req);
    return c.db.tx(async (tx) => {
      const [doc] = await tx.rows(
        `SELECT id FROM publications WHERE ${visible} AND id=$2 AND kind='policy' AND needs_ack FOR UPDATE`,
        [p.department, id],
      );
      check(doc, 404, "This policy version is unavailable.");
      const added = await tx.rows(
        "INSERT INTO acknowledgments(person,publication) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING publication",
        [p.id, id],
      );
      if (added.length) await audit(tx, p.id, "policy.acknowledge", id, req.id);
      return { ok: true };
    });
  });
  app.post("/api/admin/content", async (req) => {
    const p = user(req, "author"),
      v = draft.parse(req.body);
    if (v.kind === "policy")
      check(
        allowed(p.roles, "publish"),
        403,
        "Policy administration requires Administrator access.",
      );
    check(
      ["Internal", "Public"].includes(v.classification) || v.department,
      400,
      "Choose an authorized department for this classification.",
    );
    if (v.image)
      check(
        (
          await c.db.rows("SELECT id FROM publication_images WHERE id=$1", [
            v.image,
          ])
        ).length,
        400,
        "Choose an uploaded image.",
      );
    if (v.reference) safeLink(v.reference, c.hosts);
    return c.db.tx(async (tx) => {
      if (v.id) {
        const [saved] = await tx.rows(
          "UPDATE publications SET title=$3,summary=$4,body=$5,category=$6,owner_name=$7,classification=$8,department=$9,reference=$10,needs_ack=$11,pinned=$12,expires=$13,edit_version=edit_version+1,saved_at=now(),author=$15,image=$16 WHERE id=$1 AND edit_version=$2 AND status='Draft' AND kind=$14 RETURNING id,edit_version,saved_at",
          [
            v.id,
            v.edit_version ?? 0,
            v.title,
            v.summary,
            v.body,
            v.category,
            v.owner_name,
            v.classification,
            v.department,
            v.reference,
            v.needs_ack,
            v.pinned,
            v.expires,
            v.kind,
            p.id,
            v.image,
          ],
        );
        check(
          saved,
          409,
          "This draft changed or entered review. Reopen it to see the latest revision.",
        );
        await audit(tx, p.id, "publication.draft.edit", v.id, req.id);
        return saved;
      }
      let family: string | null = null,
        revision = 1;
      if (v.previous) {
        const [prev] = await tx.rows(
          "SELECT * FROM publications WHERE id=$1 FOR UPDATE",
          [v.previous],
        );
        check(
          prev && prev.kind === v.kind,
          404,
          "Source revision unavailable.",
        );
        family = prev.family;
        await tx.rows("SELECT pg_advisory_xact_lock(hashtext($1))", [family]);
        const [n] = await tx.rows(
          "SELECT max(revision)+1 AS n FROM publications WHERE family=$1",
          [family],
        );
        revision = n.n;
      }
      const [doc] = await tx.rows(
        `INSERT INTO publications(family,revision,kind,title,summary,body,category,owner_name,classification,department,reference,needs_ack,pinned,author,expires,image)
      VALUES(coalesce($1,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id,edit_version,saved_at`,
        [
          family,
          revision,
          v.kind,
          v.title,
          v.summary,
          v.body,
          v.category,
          v.owner_name,
          v.classification,
          v.department,
          v.reference,
          v.needs_ack,
          v.pinned,
          p.id,
          v.expires,
          v.image,
        ],
      );
      await audit(tx, p.id, "publication.draft", doc.id, req.id);
      return doc;
    });
  });
  app.post("/api/admin/content/:id/state", async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { action, when } = z
      .object({
        action: z.enum(["submit", "approve", "publish", "schedule", "archive"]),
        when: z.iso.datetime().optional(),
      })
      .strict()
      .parse(req.body);
    const p = user(req, action === "submit" ? "author" : "publish");
    return c.db.tx(async (tx) => {
      const [doc] = await tx.rows(
        "SELECT * FROM publications WHERE id=$1 FOR UPDATE",
        [id],
      );
      check(doc, 404, "Publication unavailable.");
      if (action === "submit") {
        const valid = publication.safeParse(
          Object.fromEntries(
            Object.keys(publication.shape)
              .filter((k) => k !== "previous")
              .map((k) => [
                k,
                k === "expires" && doc[k]
                  ? new Date(doc[k]).toISOString()
                  : doc[k],
              ]),
          ),
        );
        check(
          valid.success,
          400,
          "Complete the title, summary, body, category and document owner before submitting for review.",
        );
        check(
          doc.status === "Draft" &&
            (p.id === doc.author || allowed(p.roles, "publish")),
          409,
          "Only an eligible draft can enter review.",
        );
        await tx.rows(
          "UPDATE publications SET status='Pending Review' WHERE id=$1",
          [id],
        );
      }
      if (action === "approve") {
        check(
          doc.status === "Pending Review" &&
            (p.id !== doc.author ||
              (await preferences(tx)).review === "single-admin"),
          409,
          "A second authorized reviewer must approve this submission.",
        );
        await tx.rows(
          "UPDATE publications SET status='Approved',reviewer=$2 WHERE id=$1",
          [id, p.id],
        );
      }
      if (action === "publish") {
        check(doc.status === "Approved", 409, "Approval is required.");
        await publish(tx, id);
      }
      if (action === "schedule") {
        check(
          doc.status === "Approved" &&
            when &&
            Date.parse(when) > Date.now() &&
            (!doc.expires || Date.parse(when) < Date.parse(doc.expires)),
          400,
          "Choose a future publication time before expiry for an approved revision.",
        );
        await tx.rows(
          "UPDATE publications SET status='Scheduled',publish_at=$2 WHERE id=$1",
          [id, when],
        );
        await tx.rows("INSERT INTO jobs(publication,run_at) VALUES($1,$2)", [
          id,
          when,
        ]);
      }
      if (action === "archive") {
        check(doc.status !== "Archived", 409, "Already archived.");
        await tx.rows("UPDATE publications SET status='Archived' WHERE id=$1", [
          id,
        ]);
      }
      await audit(tx, p.id, "publication." + action, id, req.id);
      return { ok: true };
    });
  });
}
