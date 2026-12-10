import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { user, type Context } from "./auth.ts";
import { audit, type Db } from "./db.ts";
import { courseInput, createVersion } from "./curriculum.ts";
import { privateFile, servePrivateMedia } from "./media.ts";
import { check } from "./rules.ts";

const idParams = z.object({ id: z.uuid() });
const rev = z.number().int().positive();
const assetName = z.string().regex(/^[\w-]{1,90}\.(webm|mp4)$/);
const draftQuestion = z.strictObject({
  prompt: z.string().max(2000),
  options: z.array(z.string().max(600)).min(2).max(8),
  correct: z.number().int().min(0).max(7),
});
const draftLesson = z.strictObject({
  title: z.string().max(180),
  description: z.string().max(3000).default(""),
  asset: z.union([assetName, z.literal("")]),
  seconds: z.number().int().min(0).max(3600),
  transcript: z.string().max(16000),
});
const draftDefinition = z.strictObject({
  kind: z.enum(["course", "assessment"]),
  title: z.string().max(180),
  program: z.uuid().optional(),
  pass: z.number().int().min(1).max(100).default(80),
  watch: z.number().int().min(1).max(100).default(90),
  tries: z.number().int().min(1).max(100).default(6),
  cooldown: z.number().int().min(0).max(10080).default(0),
  validity: z.number().int().min(1).max(3650).optional(),
  questions: z.array(draftQuestion).max(100),
  modules: z
    .array(
      z.strictObject({
        title: z.string().max(180),
        overview: z.string().max(3000),
        lessons: z.array(draftLesson).max(20),
        quiz: z.array(draftQuestion).max(80),
        final: z.array(draftQuestion).max(40),
      }),
    )
    .max(30),
});
interface Asset {
  asset: string;
  title: string;
  seconds: number;
  sample: boolean;
  archived: boolean;
}
async function assets(c: Context, db: Db) {
  return db.rows<Asset>(
    `WITH catalog AS (
    SELECT asset,title,seconds,false AS sample FROM media_assets
    UNION ALL
    SELECT DISTINCT ON (l.asset) l.asset,l.title,60 AS seconds,true AS sample
    FROM lessons l JOIN modules m ON m.id=l.module JOIN versions v ON v.id=m.version
    WHERE $1 AND l.asset ~ '^lesson-[1-5]-[12][.]webm$' ORDER BY 1
  ) SELECT c.*,coalesce(a.archived,false) AS archived FROM catalog c
    LEFT JOIN media_archives a ON a.asset=c.asset ORDER BY c.title,c.asset`,
    [c.local && !c.production],
  );
}

export async function validateCourseMedia(
  c: Context,
  tx: Db,
  v: z.infer<typeof courseInput>,
) {
  if (!v.modules.length) return;
  // Serialize the short release check with archival, including assets with no archive row yet.
  await tx.rows("SELECT pg_advisory_xact_lock(420019)");
  const catalog = new Map((await assets(c, tx)).map((a) => [a.asset, a]));
  const verified = new Set<string>();
  for (const m of v.modules)
    for (const l of m.lessons) {
      const asset = catalog.get(l.asset);
      check(
        asset && !asset.archived && l.seconds === asset.seconds,
        400,
        "Choose an active library video with its registered duration.",
      );
      if (verified.has(l.asset)) continue;
      for (const file of [l.asset, l.asset.replace(/\.[^.]+$/, ".vtt")]) {
        const found = await privateFile(c, file).catch(() => null);
        check(
          found && found.size > 0,
          400,
          "The private video or its captions are unavailable.",
        );
      }
      verified.add(l.asset);
    }
}

const draftFields = "id,revision,status,updated_at,published_version";
export function courseDrafts(app: FastifyInstance, c: Context) {
  app.get("/api/admin/course-workspace", async (req) => {
    user(req, "train");
    return {
      drafts: await c.db.rows(
        `SELECT ${draftFields},definition->>'title' title,definition->>'kind' kind FROM course_drafts WHERE status<>'Published' ORDER BY updated_at DESC`,
      ),
      assets: await assets(c, c.db),
      uploads: Boolean(c.objects && process.env.CLAMD_SOCKET),
    };
  });
  app.get("/api/admin/course-drafts/:id", async (req) => {
    user(req, "train");
    const { id } = idParams.parse(req.params);
    const [row] = await c.db.rows(
      `SELECT ${draftFields}, definition FROM course_drafts WHERE id=$1`,
      [id],
    );
    check(row, 404, "Draft unavailable.");
    return row;
  });
  app.post("/api/admin/course-drafts/:id", async (req) => {
    const actor = user(req, "train"),
      { id } = idParams.parse(req.params);
    const { revision, definition } = z
      .strictObject({
        revision: z.number().int().nonnegative(),
        definition: draftDefinition,
      })
      .parse(req.body);
    return c.db.tx(async (tx) => {
      const doc = JSON.stringify(definition);
      const rows =
        revision === 0
          ? await tx.rows(
              `INSERT INTO course_drafts(id,definition,updated_by) VALUES($1,$2::jsonb,$3) ON CONFLICT(id) DO NOTHING RETURNING ${draftFields}`,
              [id, doc, actor.id],
            )
          : await tx.rows(
              `UPDATE course_drafts SET definition=$2::jsonb,updated_by=$3,updated_at=clock_timestamp(),revision=revision+1 WHERE id=$1 AND revision=$4 AND status='Draft' RETURNING ${draftFields}`,
              [id, doc, actor.id, revision],
            );
      if (!rows.length) {
        // If a response was lost, repeating the same save can recover the committed revision.
        const [same] = await tx.rows(
          `SELECT ${draftFields} FROM course_drafts WHERE id=$1 AND status='Draft' AND revision=$2 AND definition=$3::jsonb`,
          [id, revision + 1, doc],
        );
        check(
          same,
          409,
          "This draft changed. Reopen the saved draft before editing it again.",
        );
        return same;
      }
      await audit(tx, actor.id, "training.draft.save", id, req.id);
      return rows[0];
    });
  });
  app.post("/api/admin/course-drafts/:id/state", async (req) => {
    const actor = user(req, "train"),
      { id } = idParams.parse(req.params);
    const { revision, action } = z
      .strictObject({
        revision: rev,
        action: z.enum(["archive", "restore", "publish"]),
      })
      .parse(req.body);
    return c.db.tx(async (tx) => {
      const [draft] = await tx.rows(
        "SELECT * FROM course_drafts WHERE id=$1 FOR UPDATE",
        [id],
      );
      check(draft, 404, "Draft unavailable.");
      if (
        action === "publish" &&
        draft.status === "Published" &&
        draft.revision === revision + 1
      )
        return { id: draft.published_version, status: "Published" };
      check(
        draft.revision === revision,
        409,
        "This draft changed. Reopen the current revision.",
      );
      const from = action === "restore" ? "Archived" : "Draft";
      check(
        draft.status === from,
        409,
        "This action is unavailable in the current draft state.",
      );
      const status =
        action === "publish"
          ? "Published"
          : action === "restore"
            ? "Draft"
            : "Archived";
      let version: string | null = null;
      if (action === "publish") {
        const parsed = courseInput.safeParse(draft.definition);
        if (!parsed.success) {
          const problem = parsed.error.issues[0];
          check(
            false,
            400,
            "Review " +
              (problem.path.join(" / ") || "the course structure") +
              ". " +
              problem.message,
          );
        }
        await validateCourseMedia(c, tx, parsed.data);
        version = (await createVersion(tx, parsed.data)).id;
        await audit(tx, actor.id, "training.version", version, req.id);
      }
      const [result] = await tx.rows(
        `UPDATE course_drafts SET status=$2,published_version=$3,updated_by=$4,updated_at=clock_timestamp(),revision=revision+1 WHERE id=$1 RETURNING ${draftFields}`,
        [id, status, version, actor.id],
      );
      await audit(tx, actor.id, "training.draft." + action, id, req.id);
      return result;
    });
  });
  app.post("/api/admin/programs/:id/archive", async (req) => {
    const p = user(req, "train"),
      { id } = idParams.parse(req.params);
    const { archived } = z
      .strictObject({ archived: z.boolean() })
      .parse(req.body);
    return c.db.tx(async (tx) => {
      const [row] = await tx.rows(
        "UPDATE programs SET archived=$2 WHERE id=$1 RETURNING id,archived",
        [id, archived],
      );
      check(row, 404, "Program unavailable.");
      await audit(
        tx,
        p.id,
        archived ? "training.program.archive" : "training.program.restore",
        id,
        req.id,
      );
      return row;
    });
  });
  app.post("/api/admin/course-media/:asset/archive", async (req) => {
    const p = user(req, "train"),
      { asset } = z.object({ asset: assetName }).parse(req.params);
    const { archived } = z
      .strictObject({ archived: z.boolean() })
      .parse(req.body);
    return c.db.tx(async (tx) => {
      await tx.rows("SELECT pg_advisory_xact_lock(420019)");
      check(
        (await assets(c, tx)).some((a) => a.asset === asset),
        404,
        "Video unavailable.",
      );
      await tx.rows(
        "INSERT INTO media_archives(asset,archived,changed_by) VALUES($1,$2,$3) ON CONFLICT(asset) DO UPDATE SET archived=excluded.archived,changed_by=excluded.changed_by,changed_at=clock_timestamp()",
        [asset, archived, p.id],
      );
      await audit(
        tx,
        p.id,
        archived ? "training.media.archive" : "training.media.restore",
        asset,
        req.id,
      );
      return { asset, archived };
    });
  });
  app.get("/api/admin/course-media/:asset/:kind", async (req, rep) => {
    user(req, "train");
    const { asset, kind } = z
      .object({ asset: assetName, kind: z.enum(["video", "captions"]) })
      .parse(req.params);
    check(
      (await assets(c, c.db)).some((a) => a.asset === asset),
      404,
      "Video unavailable.",
    );
    return servePrivateMedia(c, req, rep, asset, kind);
  });
}
