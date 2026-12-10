import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { user, type Context } from "./auth.ts";
import { check } from "./rules.ts";
export function definitions(app: FastifyInstance, c: Context) {
  app.get("/api/admin/versions/:id", async (req) => {
    user(req, "train");
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const [v] = await c.db.rows(
      "SELECT v.title,v.program,v.pass,v.watch,v.tries,v.cooldown,v.validity,p.kind FROM versions v JOIN programs p ON p.id=v.program WHERE v.id=$1",
      [id],
    );
    check(v, 404, "Version unavailable.");
    const modules = await c.db.rows(
      "SELECT id,title,overview FROM modules WHERE version=$1 ORDER BY position",
      [id],
    );
    const questions = await c.db.rows(
      "SELECT module,final_module,prompt,options,correct FROM questions WHERE version=$1 ORDER BY id",
      [id],
    );
    const lessons = await c.db.rows(
      "SELECT l.module,l.title,l.description,l.asset,l.seconds,l.transcript FROM lessons l JOIN modules m ON m.id=l.module WHERE m.version=$1 ORDER BY m.position,l.position",
      [id],
    );
    const item = (q: Record<string, any>) => ({
      prompt: q.prompt,
      options: q.options,
      correct: q.correct,
    });
    return {
      ...v,
      validity: v.validity ?? undefined,
      modules: modules.map((m) => ({
        title: m.title,
        overview: m.overview,
        lessons: lessons
          .filter((l) => l.module === m.id)
          .map(({ module, ...l }) => l),
        quiz: questions.filter((q) => q.module === m.id).map(item),
        final: questions.filter((q) => q.final_module === m.id).map(item),
      })),
      questions: v.kind === "assessment" ? questions.map(item) : [],
    };
  });
}
