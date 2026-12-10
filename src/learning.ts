import { z } from "zod";
import { randomUUID } from "node:crypto";
import { privateFile } from "./media.ts";
import type { FastifyInstance } from "fastify";
import { audit, type Db } from "./db.ts";
import { user, type Context } from "./auth.ts";
import { check, credit, grade, shuffle } from "./rules.ts";
const pathIds = z.object({
  eid: z.uuid(),
  id: z.uuid().optional(),
  scope: z.union([z.uuid(), z.literal("final")]).optional(),
});
export const assignedSQL = `SELECT e.*,v.title,v.revision,v.pass,v.watch,v.tries,v.cooldown,p.kind,
 (SELECT count(*)::int FROM modules m WHERE m.version=e.version) modules,
 (SELECT count(distinct scope)::int FROM attempts a WHERE a.enrollment=e.id AND passed AND scope<>'final') passed_modules,
 (SELECT count(*)::int FROM lessons l JOIN modules m ON m.id=l.module WHERE m.version=e.version) lessons,
 (SELECT count(*)::int FROM progress g WHERE g.enrollment=e.id AND g.completed) finished_lessons
 FROM enrollments e JOIN versions v ON e.version=v.id JOIN programs p ON p.id=v.program`;
async function owner(db: Db, eid: string, person: string, lock = false) {
  const [e] = await db.rows(
    assignedSQL +
      " WHERE e.id=$1 AND e.person=$2 AND e.opens<=now()" +
      (lock ? " FOR UPDATE OF e" : ""),
    [eid, person],
  );
  check(e, 404, "Assignment unavailable.");
  return e;
}
async function modules(db: Db, e: Record<string, any>) {
  const list = await db.rows<{
    id: string;
    position: number;
    title: string;
    overview: string;
    passed: boolean;
    question_count: number;
  }>(
    `SELECT m.id,m.position,m.title,m.overview,EXISTS(SELECT 1 FROM attempts WHERE enrollment=$1 AND scope=m.id::text AND passed) passed,
   (SELECT count(*)::int FROM questions WHERE module=m.id) question_count FROM modules m WHERE m.version=$2 ORDER BY position`,
    [e.id, e.version],
  );
  const lessons = await db.rows(
    `SELECT l.id,l.module,l.title,l.position,l.seconds,coalesce(p.watched,0) watched,coalesce(p.completed,false) completed FROM lessons l JOIN modules m ON m.id=l.module LEFT JOIN progress p ON p.lesson=l.id AND p.enrollment=$1 WHERE m.version=$2 ORDER BY m.position,l.position`,
    [e.id, e.version],
  );
  let previous = true;
  return list.map((m) => {
    const unlocked = previous;
    previous = previous && m.passed;
    return {
      ...m,
      unlocked,
      lessons: lessons.filter((l) => l.module === m.id),
    };
  });
}
function available(e: Record<string, any>) {
  check(
    Date.parse(e.opens) <= Date.now() &&
      (!e.closes || Date.parse(e.closes) > Date.now()),
    409,
    "This assignment is outside its availability window.",
  );
}
async function lessonAccess(
  db: Db,
  eid: string,
  person: string,
  id: string,
  lock = false,
) {
  const e = await owner(db, eid, person, lock);
  available(e);
  const mod = (await modules(db, e)).find((m) =>
    m.lessons.some((l) => l.id === id),
  );
  check(mod?.unlocked, 403, "Complete earlier modules to open this lesson.");
  const [l] = await db.rows("SELECT * FROM lessons WHERE id=$1", [id]);
  return { e, l };
}
interface Item {
  id: string;
  prompt: string;
  options: { id: string; text: string }[];
  correct: string;
  domain: string;
}
function publicAttempt(a: Record<string, any>) {
  return {
    id: a.id,
    scope: a.scope,
    items: (a.items as Item[]).map(({ id, prompt, options }) => ({
      id,
      prompt,
      options,
    })),
  };
}
export function learning(app: FastifyInstance, c: Context) {
  app.get("/api/enroll/:eid", async (req) => {
    const { eid } = pathIds.parse(req.params),
      e = await owner(c.db, eid, user(req).id);
    return {
      assignment: e,
      modules: await modules(c.db, e),
      attempts: await c.db.rows(
        "SELECT id,scope,started,submitted,score,passed FROM attempts WHERE enrollment=$1 ORDER BY started DESC",
        [eid],
      ),
    };
  });
  app.get("/api/enroll/:eid/lesson/:id", async (req) => {
    const { eid, id } = pathIds.parse(req.params);
    const { l } = await lessonAccess(c.db, eid, user(req).id, id!);
    return { transcript: l.transcript, title: l.title };
  });
  for (const kind of ["video", "captions"]) {
    app.get("/api/enroll/:eid/lesson/:id/" + kind, async (req, rep) => {
      const { eid, id } = pathIds.parse(req.params);
      const { l } = await lessonAccess(c.db, eid, user(req).id, id!);
      const name =
        kind === "captions" ? l.asset.replace(/\.[^.]+$/, ".vtt") : l.asset;
      check(/^[\w-]+\.(webm|mp4|vtt)$/.test(name), 404, "Media unavailable.");
      const file = await privateFile(c, name),
        size = file.size;
      rep
        .type(
          kind === "captions"
            ? "text/vtt"
            : name.endsWith(".webm")
              ? "video/webm"
              : "video/mp4",
        )
        .header("Accept-Ranges", "bytes");
      if (!req.headers.range)
        return rep.header("Content-Length", size).send(await file.read());
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if (!range)
        return rep
          .code(416)
          .header("Content-Range", "bytes */" + size)
          .send();
      const first = Number(range[1]),
        last = range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      if (first > last || first >= size)
        return rep
          .code(416)
          .header("Content-Range", "bytes */" + size)
          .send();
      return rep
        .code(206)
        .header("Content-Length", last - first + 1)
        .header("Content-Range", `bytes ${first}-${last}/${size}`)
        .send(await file.read([first, last]));
    });
  }
  app.post("/api/enroll/:eid/lesson/:id/progress", async (req) => {
    const { eid, id } = pathIds.parse(req.params);
    const { position, begin } = z
      .object({
        position: z.number().min(0).max(3601),
        begin: z.boolean().optional(),
      })
      .strict()
      .parse(req.body);
    return c.db.tx(async (tx) => {
      const { e, l } = await lessonAccess(tx, eid, user(req).id, id!, true);
      const [old] = await tx.rows(
        "SELECT watched,extract(epoch FROM clock_timestamp()-touched)::float8 elapsed FROM progress WHERE enrollment=$1 AND lesson=$2",
        [eid, id],
      );
      const watched =
        begin || !old?.elapsed
          ? Number(old?.watched ?? 0)
          : credit(
              Number(old.watched),
              position,
              Number(old.elapsed),
              l.seconds,
            );
      // A learner can accrue engagement time in only one lesson at once.
      await tx.rows(
        "UPDATE progress SET touched=NULL WHERE enrollment=$1 AND lesson<>$2 AND touched IS NOT NULL",
        [eid, id],
      );
      await tx.rows(
        "UPDATE enrollments SET started=coalesce(started,now()) WHERE id=$1",
        [eid],
      );
      const [result] = await tx.rows(
        `INSERT INTO progress(enrollment,lesson,watched,touched,completed) VALUES($1,$2,$3,clock_timestamp(),$4)
        ON CONFLICT(enrollment,lesson) DO UPDATE SET watched=excluded.watched,touched=excluded.touched,completed=progress.completed OR excluded.completed RETURNING watched,completed`,
        [eid, id, watched, watched >= (l.seconds * e.watch) / 100],
      );
      return result;
    });
  });
  app.post("/api/enroll/:eid/quiz/:scope", async (req) => {
    const { eid, scope } = pathIds.parse(req.params);
    return c.db.tx(async (tx) => {
      const e = await owner(tx, eid, user(req).id, true);
      available(e);
      check(!e.completed, 409, "This assignment is complete.");
      const ms = await modules(tx, e);
      if (scope === "final") {
        check(
          ms.every((m) => m.passed),
          403,
          "Pass each module quiz first.",
        );
      } else {
        const m = ms.find((m) => m.id === scope);
        check(
          m?.unlocked && m.lessons.every((l) => l.completed),
          403,
          "Complete the required lessons first.",
        );
      }
      const history = await tx.rows(
        "SELECT * FROM attempts WHERE enrollment=$1 AND scope=$2 ORDER BY started DESC",
        [eid, scope],
      );
      check(
        !history.some((a) => a.passed),
        409,
        "This quiz has already been passed.",
      );
      if (history[0] && !history[0].submitted) return publicAttempt(history[0]);
      check(
        history.length < e.tries,
        409,
        "The configured attempt limit has been reached.",
      );
      if (history[0])
        check(
          Date.now() >= Date.parse(history[0].submitted) + e.cooldown * 60000,
          409,
          "The retake cooldown is still active.",
        );
      const pool = await tx.rows(
        "SELECT * FROM questions WHERE version=$1 AND module IS NOT DISTINCT FROM $2::uuid",
        [e.version, scope === "final" ? null : scope],
      );
      check(pool.length, 409, "No questions are configured.");
      const items: Item[] = shuffle(pool).map((q) => {
        const opts = (q.options as string[]).map((text) => ({
          id: randomUUID(),
          text,
        }));
        return {
          id: q.id,
          prompt: q.prompt,
          domain: q.domain,
          options: shuffle(opts),
          correct: opts[q.correct].id,
        };
      });
      const [a] = await tx.rows(
        "INSERT INTO attempts(enrollment,scope,items) VALUES($1,$2,$3::jsonb) RETURNING *",
        [eid, scope, JSON.stringify(items)],
      );
      await tx.rows(
        "UPDATE enrollments SET started=coalesce(started,now()) WHERE id=$1",
        [eid],
      );
      return publicAttempt(a);
    });
  });
  app.post("/api/enroll/:eid/submit/:id", async (req) => {
    const { eid, id } = pathIds.parse(req.params);
    const { answers } = z
      .object({ answers: z.record(z.uuid(), z.uuid()) })
      .strict()
      .parse(req.body);
    return c.db.tx(async (tx) => {
      const person = user(req),
        e = await owner(tx, eid, person.id, true);
      const [a] = await tx.rows(
        "SELECT * FROM attempts WHERE id=$1 AND enrollment=$2 FOR UPDATE",
        [id, eid],
      );
      check(a, 404, "Attempt unavailable.");
      if (a.submitted) return { score: Number(a.score), passed: a.passed };
      available(e);
      const items = a.items as Item[];
      check(
        Object.keys(answers).length === items.length &&
          items.every((q) => q.options.some((o) => o.id === answers[q.id])),
        400,
        "Select one answer for every question.",
      );
      const correct = items.filter((q) => answers[q.id] === q.correct).length,
        result = grade(correct, items.length, e.pass);
      await tx.rows(
        "UPDATE attempts SET answers=$2::jsonb,submitted=now(),score=$3,passed=$4,correct_count=$5 WHERE id=$1",
        [id, JSON.stringify(answers), result.score, result.passed, correct],
      );
      if (result.passed && a.scope === "final") {
        check(
          (await modules(tx, e)).every((m) => m.passed),
          409,
          "Module requirements are incomplete.",
        );
        await tx.rows("UPDATE enrollments SET completed=now() WHERE id=$1", [
          eid,
        ]);
        if (e.kind === "course")
          await tx.rows(
            "INSERT INTO certificates(enrollment,holder,title,revision,score) VALUES($1,$2,$3,$4,$5)",
            [eid, person.name, e.title, e.revision, result.score],
          );
        await audit(tx, person.id, "assignment.complete", eid, req.id);
      }
      await audit(tx, person.id, "attempt.submit", id!, req.id);
      return result;
    });
  });
}
