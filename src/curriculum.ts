import { z } from "zod";
import { Problem } from "./rules.ts";
import type { Db } from "./db.ts";
export const item = z
  .object({
    prompt: z.string().trim().min(5).max(2000),
    options: z.array(z.string().min(1).max(600)).min(2).max(8),
    correct: z.number().int().min(0),
  })
  .strict()
  .refine(
    (q) =>
      q.correct < q.options.length &&
      new Set(q.options).size === q.options.length,
    "Invalid answer options",
  );
export const lesson = z.object({
  title: z.string().min(1).max(180),
  description: z.string().max(3000).default(""),
  asset: z.string().regex(/^[\w-]{1,90}\.(webm|mp4)$/),
  seconds: z.number().int().min(1).max(3600).default(60),
  transcript: z.string().min(1).max(16000),
});
export const courseModule = z.object({
  title: z.string().min(1).max(180),
  overview: z.string().min(1).max(3000),
  lessons: z.array(lesson).min(1).max(20),
  quiz: z.array(item).min(1).max(80),
  final: z.array(item).min(1).max(40),
});
export const courseInput = z
  .object({
    kind: z.enum(["course", "assessment"]),
    title: z.string().trim().min(3).max(180),
    program: z.uuid().optional(),
    pass: z.number().int().min(1).max(100).default(80),
    watch: z.number().int().min(1).max(100).default(90),
    tries: z.number().int().min(1).max(100).default(6),
    cooldown: z.number().int().min(0).max(10080).default(0),
    validity: z.number().int().min(1).max(3650).optional(),
    modules: z.array(courseModule).max(30).default([]),
    questions: z.array(item).max(100).default([]),
  })
  .strict()
  .refine(
    (v) =>
      v.kind === "course"
        ? v.modules.length > 0 && !v.questions.length
        : !v.modules.length && v.questions.length > 0,
    "Supply modules for a course or questions for an assessment.",
  );
export async function createVersion(
  tx: Db,
  input: z.infer<typeof courseInput>,
) {
  let program = input.program;
  if (!program) {
    [{ id: program }] = await tx.rows(
      "INSERT INTO programs(name,kind) VALUES($1,$2) RETURNING id",
      [input.title, input.kind],
    );
  }
  const [parent] = await tx.rows(
    "SELECT kind,archived FROM programs WHERE id=$1 FOR UPDATE",
    [program],
  );
  if (parent?.kind !== input.kind)
    throw new Problem(400, "Program type does not match.");
  if (parent.archived)
    throw new Problem(409, "Restore the program before publishing a version.");
  const [v] = await tx.rows(
    "INSERT INTO versions(program,revision,title,pass,watch,tries,cooldown,validity) SELECT $1,coalesce(max(revision),0)+1,$2,$3,$4,$5,$6,$7 FROM versions WHERE program=$1 RETURNING id,revision",
    [
      program,
      input.title,
      input.pass,
      input.watch,
      input.tries,
      input.cooldown,
      input.validity ?? null,
    ],
  );
  const add = async (
    q: z.infer<typeof item>,
    module: string | null,
    domain: string,
    finalModule: string | null = null,
  ) => {
    await tx.rows(
      "INSERT INTO questions(version,module,domain,prompt,options,correct,final_module) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7)",
      [
        v.id,
        module,
        domain,
        q.prompt,
        JSON.stringify(q.options),
        q.correct,
        finalModule,
      ],
    );
  };
  for (const [i, m] of input.modules.entries()) {
    const [mod] = await tx.rows(
      "INSERT INTO modules(version,position,title,overview) VALUES($1,$2,$3,$4) RETURNING id",
      [v.id, i + 1, m.title, m.overview],
    );
    for (const [j, l] of m.lessons.entries())
      await tx.rows(
        "INSERT INTO lessons(module,position,title,asset,transcript,seconds,description) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          mod.id,
          j + 1,
          l.title,
          l.asset,
          l.transcript,
          l.seconds,
          l.description,
        ],
      );
    for (const q of m.quiz) await add(q, mod.id, m.title);
    for (const q of m.final) await add(q, null, m.title, mod.id);
  }
  for (const q of input.questions) await add(q, null, input.title);
  return v;
}
