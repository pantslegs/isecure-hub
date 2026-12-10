import { useState } from "react";
import { api } from "./types";
type Question = { prompt: string; options: string[]; correct: number };
type Lesson = {
  title: string;
  asset: string;
  seconds: number;
  transcript: string;
};
type Module = {
  title: string;
  overview: string;
  lessons: Lesson[];
  quiz: Question[];
  final: Question[];
};
type Model = {
  title: string;
  kind: "assessment" | "course";
  program?: string;
  pass: number;
  watch: number;
  tries: number;
  validity?: number;
  cooldown: number;
  questions: Question[];
  modules: Module[];
};
type Version = { id: string; revision: number; title: string; kind: string };
const question = (): Question => ({
  prompt: "",
  options: ["", ""],
  correct: 0,
});
const lesson = (): Lesson => ({
  title: "",
  asset: "",
  seconds: 60,
  transcript: "",
});
const module = (): Module => ({
  title: "",
  overview: "",
  lessons: [lesson()],
  quiz: [question()],
  final: [question()],
});
const initial = (kind: Model["kind"]): Model => ({
  title: "",
  kind,
  pass: 80,
  watch: 90,
  tries: 6,
  cooldown: 0,
  questions: kind === "assessment" ? [question()] : [],
  modules: kind === "course" ? [module()] : [],
});
function Questions({
  name,
  list,
  change,
}: {
  name: string;
  list: Question[];
  change: (v: Question[]) => void;
}) {
  const update = (i: number, q: Question) =>
    change(list.map((v, j) => (j === i ? q : v)));
  return (
    <div className="builder-block">
      <h3>{name}</h3>
      {list.map((q, i) => (
        <fieldset key={i}>
          <legend>Question {i + 1}</legend>
          <label>
            Prompt
            <input
              required
              value={q.prompt}
              minLength={5}
              onChange={(e) => update(i, { ...q, prompt: e.target.value })}
            />
          </label>
          {q.options.map((o, j) => (
            <div key={j} className="option-row">
              <input
                aria-label={"Option " + (j + 1)}
                required
                value={o}
                onChange={(e) =>
                  update(i, {
                    ...q,
                    options: q.options.map((v, k) =>
                      k === j ? e.target.value : v,
                    ),
                  })
                }
              />
              <label className="choice">
                <input
                  aria-label={"Mark option " + (j + 1) + " correct"}
                  type="radio"
                  checked={q.correct === j}
                  onChange={() => update(i, { ...q, correct: j })}
                />
                Correct
              </label>
            </div>
          ))}
          <div className="actions">
            <button
              type="button"
              disabled={q.options.length >= 8}
              onClick={() => update(i, { ...q, options: [...q.options, ""] })}
            >
              Add option
            </button>
            {list.length > 1 && (
              <button
                type="button"
                onClick={() => change(list.filter((_, j) => j !== i))}
              >
                Remove draft question
              </button>
            )}
          </div>
        </fieldset>
      ))}
      <button type="button" onClick={() => change([...list, question()])}>
        Add question
      </button>
    </div>
  );
}
export function VersionForm({
  versions,
  save,
  busy,
}: {
  versions: Version[];
  save: (v: unknown) => Promise<void>;
  busy: boolean;
}) {
  const [v, V] = useState<Model>(initial("assessment")),
    [err, E] = useState(""),
    [source, S] = useState(""),
    [loading, L] = useState(false);
  function edit(p: Partial<Model>) {
    V({ ...v, ...p });
  }
  function editModule(i: number, p: Partial<Module>) {
    edit({ modules: v.modules.map((m, j) => (i === j ? { ...m, ...p } : m)) });
  }
  async function clone(id: string) {
    S(id);
    E("");
    if (!id) {
      V(initial(v.kind));
      return;
    }
    L(true);
    try {
      V(await api<Model>("/api/admin/versions/" + id));
    } catch (e) {
      E((e as Error).message);
    } finally {
      L(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(v);
      }}
    >
      <label>
        Start from an existing version
        <select
          value={source}
          disabled={loading}
          onChange={(e) => clone(e.target.value)}
        >
          <option value="">New program</option>
          {versions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} · v{s.revision}
            </option>
          ))}
        </select>
      </label>
      {err && <p role="alert">{err}</p>}
      <label>
        Type
        <select
          disabled={!!source}
          value={v.kind}
          onChange={(e) => V(initial(e.target.value as Model["kind"]))}
        >
          <option value="assessment">Standalone assessment</option>
          <option value="course">Training course</option>
        </select>
      </label>
      <label>
        Version title
        <input
          required
          minLength={3}
          value={v.title}
          onChange={(e) => edit({ title: e.target.value })}
        />
      </label>
      <div className="form-grid">
        {(
          [
            ["pass", "Passing percentage", 1, 100],
            ["tries", "Attempt limit", 1, 100],
            ["cooldown", "Cooldown (minutes)", 0, 10080],
            ["watch", "Video completion (%)", 1, 100],
            ["validity", "Validity (days)", 1, 3650],
          ] as const
        ).map(([key, label, min, max]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              min={min}
              max={max}
              required={key !== "validity"}
              value={v[key] ?? ""}
              onChange={(e) =>
                edit({
                  [key]:
                    e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </label>
        ))}
      </div>
      <small>
        With two equally weighted questions, an 80% threshold requires both
        correct answers.
      </small>
      {v.kind === "assessment" ? (
        <Questions
          name="Assessment questions"
          list={v.questions}
          change={(questions) => edit({ questions })}
        />
      ) : (
        <>
          {v.modules.map((m, i) => (
            <details
              key={i}
              className="builder-block"
              open={v.modules.length === 1 || undefined}
            >
              <summary>
                Module {i + 1} · {m.title || "New module"}
              </summary>
              <label>
                Module title
                <input
                  required
                  value={m.title}
                  onChange={(e) => editModule(i, { title: e.target.value })}
                />
              </label>
              <label>
                Overview and learning objectives
                <textarea
                  required
                  value={m.overview}
                  onChange={(e) => editModule(i, { overview: e.target.value })}
                />
              </label>
              {m.lessons.map((l, j) => {
                const upd = (p: Partial<Lesson>) =>
                  editModule(i, {
                    lessons: m.lessons.map((x, k) =>
                      j === k ? { ...x, ...p } : x,
                    ),
                  });
                return (
                  <fieldset key={j}>
                    <legend>Lesson {j + 1}</legend>
                    <label>
                      Lesson title
                      <input
                        required
                        value={l.title}
                        onChange={(e) => upd({ title: e.target.value })}
                      />
                    </label>
                    <label>
                      Private media asset name
                      <input
                        required
                        value={l.asset}
                        onChange={(e) => upd({ asset: e.target.value })}
                      />
                    </label>
                    <label>
                      Duration (seconds)
                      <input
                        required
                        min={1}
                        max={3600}
                        type="number"
                        value={l.seconds}
                        onChange={(e) =>
                          upd({ seconds: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label>
                      Transcript
                      <textarea
                        required
                        value={l.transcript}
                        onChange={(e) => upd({ transcript: e.target.value })}
                      />
                    </label>
                    {m.lessons.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          editModule(i, {
                            lessons: m.lessons.filter((_, k) => k !== j),
                          })
                        }
                      >
                        Remove draft lesson
                      </button>
                    )}
                  </fieldset>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  editModule(i, { lessons: [...m.lessons, lesson()] })
                }
              >
                Add lesson
              </button>
              <Questions
                name="Module quiz"
                list={m.quiz}
                change={(quiz) => editModule(i, { quiz })}
              />
              <Questions
                name="Final examination questions for this module"
                list={m.final}
                change={(final) => editModule(i, { final })}
              />
              {v.modules.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    edit({ modules: v.modules.filter((_, j) => i !== j) })
                  }
                >
                  Remove draft module
                </button>
              )}
            </details>
          ))}
          <button
            type="button"
            onClick={() => edit({ modules: [...v.modules, module()] })}
          >
            Add module
          </button>
        </>
      )}
      <button className="primary" disabled={busy || loading}>
        Publish immutable version
      </button>
    </form>
  );
}
