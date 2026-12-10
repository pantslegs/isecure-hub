import { useEffect, useRef, useState } from "react";
import "./builder.css";
import {
  ArrowDown,
  ArrowUp,
  Archive,
  CheckCircle2,
  Film,
  GripVertical,
  Layers,
  Save,
  Upload,
} from "lucide-react";
import { api } from "./types";
type Question = { prompt: string; options: string[]; correct: number };
type Lesson = {
  title: string;
  description: string;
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
type Version = {
  id: string;
  revision: number;
  title: string;
  kind: string;
  program?: string;
  archived?: boolean;
};
const question = (): Question => ({
  prompt: "",
  options: ["", ""],
  correct: 0,
});
const lesson = (): Lesson => ({
  description: "",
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
type Asset = {
  asset: string;
  title: string;
  seconds: number;
  archived: boolean;
  sample: boolean;
};
type Draft = {
  id: string;
  title?: string;
  kind?: string;
  revision: number;
  status: "Draft" | "Archived" | "Published";
  updated_at: string;
  definition?: Model;
};
type Workspace = { assets: Asset[]; drafts: Draft[]; uploads: boolean };
type Settings = Pick<Model, "pass" | "watch" | "tries">;
function move<T>(items: T[], from: number, to: number) {
  const next = items.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
function OrderControls({
  index,
  count,
  apply,
  label,
}: {
  index: number;
  count: number;
  apply: (to: number) => void;
  label: string;
}) {
  return (
    <div className="actions order-controls">
      <button
        type="button"
        aria-label={"Move " + label + " earlier"}
        disabled={index === 0}
        onClick={() => apply(index - 1)}
      >
        <ArrowUp size={16} /> Earlier
      </button>
      <button
        type="button"
        aria-label={"Move " + label + " later"}
        disabled={index === count - 1}
        onClick={() => apply(index + 1)}
      >
        <ArrowDown size={16} /> Later
      </button>
    </div>
  );
}
function VideoPreview({ asset }: { asset: string }) {
  const route = "/api/admin/course-media/" + encodeURIComponent(asset);
  return (
    <video key={asset} controls playsInline preload="metadata">
      <source src={route + "/video"} />
      <track
        kind="captions"
        srcLang="en"
        label="English"
        src={route + "/captions"}
      />
    </video>
  );
}
async function encodeVideo(blob: Blob) {
  if (blob.size > 16 * 1024 * 1024)
    throw Error("Choose a WebM video up to 16 MiB.");
  return new Promise<string>((ok, fail) => {
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result).split(",")[1]);
    reader.onerror = () => fail(Error("The selected file could not be read."));
    reader.readAsDataURL(blob);
  });
}
function UploadAsset({
  current,
  done,
}: {
  current?: Asset;
  done: (asset: string) => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <details className="asset-upload">
      <summary>
        <Upload size={16} /> Upload video or replace captions
      </summary>
      <form
        ref={formRef}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            const video = f.get("video") as File,
              subtitles = f.get("captions") as File;
            if (!subtitles.size || subtitles.size > 100000)
              throw Error("Choose a WebVTT caption file up to 100 KB.");
            let blob: Blob = video;
            if (!video.size) {
              if (!current || current.archived)
                throw Error(
                  "Choose a video, or select an active existing video to replace its captions.",
                );
              const resp = await fetch(
                "/api/admin/course-media/" +
                  encodeURIComponent(current.asset) +
                  "/video",
              );
              if (!resp.ok)
                throw Error("The original video could not be loaded.");
              blob = await resp.blob();
            }
            const r = await api<{ asset: string }>("/api/admin/media", {
              title: f.get("title"),
              name: video.size ? video.name : "revised-captions.webm",
              seconds: video.size ? Number(f.get("seconds")) : current!.seconds,
              video: await encodeVideo(blob),
              captions: await subtitles.text(),
            });
            await done(r.asset);
            formRef.current?.reset();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Library title
          <input
            name="title"
            defaultValue={current?.title}
            required
            maxLength={180}
          />
        </label>
        <label>
          WebM video
          <input
            type="file"
            name="video"
            accept=".webm,video/webm"
            required={!current}
          />
        </label>
        {current && (
          <small>
            Leave the video empty to keep its footage and replace the captions.
          </small>
        )}
        <label>
          Video duration in seconds
          <input
            name="seconds"
            type="number"
            required
            defaultValue={current?.seconds ?? 60}
            min={1}
            max={3600}
          />
        </label>
        <label>
          English captions
          <input name="captions" type="file" accept=".vtt,text/vtt" required />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} type="submit">
          {busy ? "Scanning upload…" : "Scan and add to library"}
        </button>
      </form>
    </details>
  );
}
export function VersionForm({
  versions,
  busy = false,
  onPublished,
  initialVersion,
  kind = "course",
}: {
  versions: Version[];
  busy?: boolean;
  onPublished?: () => void | Promise<void>;
  initialVersion?: string;
  kind?: Model["kind"];
}) {
  const [model, setModel] = useState<Model>(() => initial(kind));
  const [ws, setWs] = useState<Workspace>({
    drafts: [],
    assets: [],
    uploads: false,
  });
  const [settings, setSettings] = useState<Settings>({
    pass: 80,
    watch: 90,
    tries: 6,
  });
  const [record, setRecord] = useState<Draft | null>(null),
    [newId, setNewId] = useState(() => crypto.randomUUID());
  const [source, setSource] = useState(""),
    [tab, setTab] = useState("Outline"),
    [moduleIndex, setModuleIndex] = useState(0);
  const [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [dirty, setDirty] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(""),
    [dragged, setDragged] = useState<number | null>(null);
  const [programStates, setProgramStates] = useState<Record<string, boolean>>(
    {},
  );
  const isBusy = saving || busy,
    m = model.modules[moduleIndex];
  const archived = record?.status === "Archived";
  const selectedVersion = versions.find((x) => x.id === source);
  const programArchived = model.program
    ? (programStates[model.program] ??
      versions.find((x) => x.program === model.program)?.archived ??
      false)
    : false;
  function edit(p: Partial<Model>) {
    setModel({ ...model, ...p });
    setDirty(true);
    setStatus("");
  }
  function editModule(p: Partial<Module>) {
    edit({
      modules: model.modules.map((x, i) =>
        i === moduleIndex ? { ...x, ...p } : x,
      ),
    });
  }
  function editLesson(j: number, p: Partial<Lesson>) {
    editModule({
      lessons: m.lessons.map((x, k) => (k === j ? { ...x, ...p } : x)),
    });
  }
  async function refresh() {
    setWs(await api<Workspace>("/api/admin/course-workspace"));
  }
  useEffect(() => {
    let live = true;
    Promise.all([
      api<Workspace>("/api/admin/course-workspace"),
      api<Settings>("/api/admin/defaults"),
      initialVersion
        ? api<Model>("/api/admin/versions/" + initialVersion)
        : Promise.resolve(null),
    ])
      .then(([w, d, v]) => {
        if (!live) return;
        setWs(w);
        const defaults = { pass: d.pass, watch: d.watch, tries: d.tries };
        setSettings(defaults);
        setModel(v ?? { ...initial(kind), ...defaults });
        setSource(initialVersion ?? "");
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [initialVersion, kind]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function action(fn: () => Promise<void>) {
    setSaving(true);
    setError("");
    setStatus("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  function start(v: Model, key: string, d: Draft | null) {
    setRecord(d);
    setNewId(crypto.randomUUID());
    setSource(key);
    setModel(v);
    setModuleIndex(0);
    setSelectedAsset("");
    setTab("Outline");
    setDirty(false);
  }
  async function switchSource(key: string) {
    if (
      dirty &&
      !window.confirm("Discard unsaved changes and open the selected item?")
    )
      return;
    await action(async () => {
      if (key.startsWith("draft/")) {
        const d = await api<Draft>("/api/admin/course-drafts/" + key.slice(6));
        start(d.definition!, key, d);
      } else if (key) {
        start(await api<Model>("/api/admin/versions/" + key), key, null);
      } else start({ ...initial(kind), ...settings }, "", null);
    });
  }
  async function persist() {
    const d = await api<Draft>(
      "/api/admin/course-drafts/" + (record?.id ?? newId),
      { revision: record?.revision ?? 0, definition: model },
    );
    setRecord(d);
    setSource("draft/" + d.id);
    setDirty(false);
    return d;
  }
  function changeDraft(actionName: "publish" | "archive" | "restore") {
    if (
      actionName === "archive" &&
      !window.confirm("Archive this saved draft? Its content can be restored.")
    )
      return;
    if (
      actionName === "publish" &&
      !window.confirm("Publish this definition as a new training version?")
    )
      return;
    void action(async () => {
      const d =
        actionName === "restore"
          ? record!
          : dirty || !record
            ? await persist()
            : record;
      const next = await api<Draft>(
        "/api/admin/course-drafts/" + d.id + "/state",
        { revision: d.revision, action: actionName },
      );
      setRecord(next);
      setDirty(false);
      await refresh();
      if (actionName === "publish") {
        setStatus("Version published.");
        await onPublished?.();
      } else
        setStatus(
          actionName === "restore" ? "Draft restored." : "Draft archived.",
        );
    });
  }
  function transferLesson(j: number, to: number) {
    const l = m.lessons[j];
    edit({
      modules: model.modules.map((item, k) => {
        if (k === moduleIndex)
          return { ...item, lessons: item.lessons.filter((_, n) => n !== j) };
        if (k === to) return { ...item, lessons: [...item.lessons, l] };
        return item;
      }),
    });
  }
  const currentAsset = ws.assets.find((a) => a.asset === selectedAsset);
  return (
    <div className="course-editor">
      <fieldset disabled={isBusy}>
        <label>
          Program or saved draft
          <select
            value={source}
            onChange={(e) => void switchSource(e.target.value)}
          >
            <option value="">New program</option>
            <optgroup label="Saved drafts">
              {ws.drafts.map((d) => (
                <option key={d.id} value={"draft/" + d.id}>
                  {d.title || "Untitled " + d.kind} · {d.status}
                </option>
              ))}
            </optgroup>
            <optgroup label="Published programs">
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} · v{v.revision}
                  {(programStates[v.program ?? ""] ?? v.archived)
                    ? " · Archived"
                    : ""}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        {selectedVersion?.program && (
          <button
            type="button"
            onClick={() => {
              const pg = selectedVersion.program!;
              if (
                !window.confirm(
                  programArchived
                    ? "Restore this program for future assignments?"
                    : "Archive the program and stop future assignments? Existing learning records will be retained.",
                )
              )
                return;
              void action(async () => {
                await api("/api/admin/programs/" + pg + "/archive", {
                  archived: !programArchived,
                });
                setProgramStates({ ...programStates, [pg]: !programArchived });
                setStatus(
                  programArchived ? "Program restored." : "Program archived.",
                );
              });
            }}
          >
            <Archive size={15} />
            {programArchived ? "Restore program" : "Archive program"}
          </button>
        )}
      </fieldset>
      {error && (
        <div className="note" role="alert">
          {error}
        </div>
      )}
      {status && (
        <p className="note" role="status">
          <CheckCircle2 size={16} /> {status}
        </p>
      )}
      {record?.status === "Published" ? (
        <p>Published version saved.</p>
      ) : (
        <>
          <div className="draft-ribbon">
            <span>
              {record?.status ?? (source ? "Working copy" : "New draft")}
            </span>
            <small>
              {dirty
                ? "Unsaved changes"
                : record
                  ? "Saved revision " + record.revision
                  : ""}
            </small>
          </div>
          <div className="editor-switches" aria-label="Course editor views">
            {["Outline", "Rules", "Media library", "Learner preview"].map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ),
            )}
          </div>
          <fieldset
            disabled={isBusy || archived || programArchived}
            className="editor-panel"
          >
            {tab === "Outline" && (
              <>
                <div className="form-grid">
                  <label>
                    Program title
                    <input
                      maxLength={180}
                      value={model.title}
                      onChange={(e) => edit({ title: e.target.value })}
                    />
                  </label>
                  <label>
                    Program type
                    <select
                      value={model.kind}
                      disabled={!!source || !!record}
                      onChange={(e) => {
                        const t = e.target.value as Model["kind"];
                        if (
                          dirty &&
                          !window.confirm(
                            "Change program type and clear the current outline?",
                          )
                        )
                          return;
                        edit({
                          ...initial(t),
                          ...settings,
                          title: model.title,
                        });
                      }}
                    >
                      <option value="course">Training course</option>
                      <option value="assessment">Standalone assessment</option>
                    </select>
                  </label>
                </div>
                {model.kind === "assessment" ? (
                  <Questions
                    name="Assessment questions"
                    list={model.questions}
                    change={(questions) => edit({ questions })}
                  />
                ) : (
                  <>
                    <div className="module-select">
                      <label>
                        <Layers size={16} /> Select module
                        <select
                          value={moduleIndex}
                          onChange={(e) =>
                            setModuleIndex(Number(e.target.value))
                          }
                        >
                          {model.modules.map((x, i) => (
                            <option key={i} value={i}>
                              {i + 1}. {x.title || "Untitled module"}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={model.modules.length >= 30}
                        onClick={() => {
                          edit({ modules: [...model.modules, module()] });
                          setModuleIndex(model.modules.length);
                        }}
                      >
                        Add module
                      </button>
                    </div>
                    {m && (
                      <div className="builder-block">
                        <h3>Module {moduleIndex + 1}</h3>
                        <label>
                          Module title
                          <input
                            maxLength={180}
                            value={m.title}
                            onChange={(e) =>
                              editModule({ title: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Overview and learning objectives
                          <textarea
                            maxLength={3000}
                            value={m.overview}
                            onChange={(e) =>
                              editModule({ overview: e.target.value })
                            }
                          />
                        </label>
                        <OrderControls
                          index={moduleIndex}
                          count={model.modules.length}
                          label="module"
                          apply={(to) => {
                            edit({
                              modules: move(model.modules, moduleIndex, to),
                            });
                            setModuleIndex(to);
                          }}
                        />
                        <h3>Manage lessons</h3>
                        {m.lessons.map((l, j) => (
                          <details
                            key={moduleIndex + "-" + j}
                            className="lesson-editor"
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (dragged !== null && dragged !== j)
                                editModule({
                                  lessons: move(m.lessons, dragged, j),
                                });
                              setDragged(null);
                            }}
                          >
                            <summary>
                              <span
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData(
                                    "text/plain",
                                    String(j),
                                  );
                                  setDragged(j);
                                }}
                                onDragEnd={() => setDragged(null)}
                                aria-hidden="true"
                              >
                                <GripVertical size={16} />
                              </span>{" "}
                              {j + 1}. {l.title || "Untitled lesson"}
                            </summary>
                            <label>
                              Lesson title
                              <input
                                maxLength={180}
                                value={l.title}
                                onChange={(e) =>
                                  editLesson(j, { title: e.target.value })
                                }
                              />
                            </label>
                            <label>
                              Video description
                              <textarea
                                maxLength={3000}
                                value={l.description || ""}
                                onChange={(e) =>
                                  editLesson(j, { description: e.target.value })
                                }
                              />
                            </label>
                            <label>
                              Video source
                              <select
                                value={l.asset}
                                onChange={(e) => {
                                  const a = ws.assets.find(
                                    (x) => x.asset === e.target.value,
                                  );
                                  editLesson(j, {
                                    asset: a?.asset ?? "",
                                    seconds: a?.seconds ?? 60,
                                  });
                                }}
                              >
                                <option value="">Choose a private video</option>
                                {ws.assets
                                  .filter(
                                    (x) => !x.archived || x.asset === l.asset,
                                  )
                                  .map((x) => (
                                    <option
                                      disabled={x.archived}
                                      key={x.asset}
                                      value={x.asset}
                                    >
                                      {x.title} · {x.seconds}s
                                      {x.sample ? " · Sample" : ""}
                                      {x.archived ? " · Archived" : ""}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label>
                              Transcript
                              <textarea
                                maxLength={16000}
                                value={l.transcript}
                                onChange={(e) =>
                                  editLesson(j, { transcript: e.target.value })
                                }
                              />
                            </label>
                            <OrderControls
                              index={j}
                              count={m.lessons.length}
                              label="lesson"
                              apply={(to) =>
                                editModule({ lessons: move(m.lessons, j, to) })
                              }
                            />
                            {model.modules.length > 1 && (
                              <label>
                                Move lesson to another module
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value !== "")
                                      transferLesson(j, Number(e.target.value));
                                  }}
                                >
                                  <option value="">Select destination</option>
                                  {model.modules.map(
                                    (x, i) =>
                                      i !== moduleIndex && (
                                        <option
                                          key={i}
                                          value={i}
                                          disabled={x.lessons.length >= 20}
                                        >
                                          {i + 1}.{" "}
                                          {x.title || "Untitled module"}
                                        </option>
                                      ),
                                  )}
                                </select>
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    "Remove this lesson from the draft?",
                                  )
                                )
                                  editModule({
                                    lessons: m.lessons.filter(
                                      (_, k) => j !== k,
                                    ),
                                  });
                              }}
                            >
                              Remove lesson from draft
                            </button>
                          </details>
                        ))}
                        <button
                          type="button"
                          disabled={m.lessons.length >= 20}
                          onClick={() =>
                            editModule({ lessons: [...m.lessons, lesson()] })
                          }
                        >
                          Add lesson
                        </button>
                        <details>
                          <summary>
                            Module quiz and final examination bank
                          </summary>
                          <Questions
                            name="Module quiz"
                            list={m.quiz}
                            change={(quiz) => editModule({ quiz })}
                          />
                          <Questions
                            name="Final examination questions"
                            list={m.final}
                            change={(final) => editModule({ final })}
                          />
                        </details>
                        <button
                          type="button"
                          disabled={model.modules.length <= 1}
                          onClick={() => {
                            if (
                              window.confirm(
                                "Remove this module and its lessons from the draft?",
                              )
                            ) {
                              edit({
                                modules: model.modules.filter(
                                  (_, i) => i !== moduleIndex,
                                ),
                              });
                              setModuleIndex(0);
                            }
                          }}
                        >
                          Remove module from draft
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
            {tab === "Rules" && (
              <>
                <h3>Scoring and renewal</h3>
                <div className="form-grid">
                  {(
                    [
                      ["pass", "Passing score (%)", 1, 100],
                      ["tries", "Attempt limit", 1, 100],
                      ["cooldown", "Retake cooldown (minutes)", 0, 10080],
                      ["watch", "Video completion (%)", 1, 100],
                      ["validity", "Validity (days)", 1, 3650],
                    ] as const
                  )
                    .filter(([k]) => k !== "watch" || model.kind === "course")
                    .map(([k, title, min, max]) => (
                      <label key={k}>
                        {title}
                        <input
                          type="number"
                          min={min}
                          max={max}
                          value={model[k] ?? ""}
                          onChange={(e) =>
                            edit({
                              [k]:
                                e.target.value === ""
                                  ? undefined
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    ))}
                </div>
                <p>
                  With two equally weighted questions, an 80% pass threshold
                  requires two correct answers.
                </p>
              </>
            )}
            {tab === "Media library" && (
              <>
                <label>
                  <Film size={16} /> Private videos
                  <select
                    value={selectedAsset}
                    onChange={(e) => setSelectedAsset(e.target.value)}
                  >
                    <option value="">Select a video</option>
                    {ws.assets.map((a) => (
                      <option value={a.asset} key={a.asset}>
                        {a.title} · {a.sample ? "Sample" : "Scanned"}
                        {a.archived ? " · Archived" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {currentAsset && (
                  <>
                    <h3>{currentAsset.title}</h3>
                    <p>
                      {currentAsset.seconds} seconds ·{" "}
                      {currentAsset.sample
                        ? "Demonstration content"
                        : "Scanned private upload"}{" "}
                      · {currentAsset.archived ? "Archived" : "Available"}
                    </p>
                    <VideoPreview asset={currentAsset.asset} />
                    {model.kind === "course" && (
                      <section className="media-module-actions">
                        <h3>Add video to a course module</h3>
                        <label>
                          Destination module
                          <select
                            value={moduleIndex}
                            onChange={(e) =>
                              setModuleIndex(Number(e.target.value))
                            }
                          >
                            {model.modules.map((mod, i) => (
                              <option key={i} value={i}>
                                {i + 1}. {mod.title || "Untitled module"}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          disabled={
                            currentAsset.archived ||
                            !m ||
                            m.lessons.length >= 20
                          }
                          onClick={() => {
                            editModule({
                              lessons: [
                                ...m.lessons,
                                {
                                  ...lesson(),
                                  title: currentAsset.title,
                                  asset: currentAsset.asset,
                                  seconds: currentAsset.seconds,
                                },
                              ],
                            });
                            setStatus(
                              "Video added to the selected module draft. Add its transcript and save your changes.",
                            );
                          }}
                        >
                          Add selected video as a lesson
                        </button>
                        {m && (
                          <div>
                            <h3>Videos in {m.title || "this module"}</h3>
                            {m.lessons.map((item, index) => (
                              <div key={index} className="listrow">
                                <span>{item.title || "Untitled lesson"}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      confirm(
                                        "Remove this lesson from the module draft?",
                                      )
                                    )
                                      editModule({
                                        lessons: m.lessons.filter(
                                          (_, j) => j !== index,
                                        ),
                                      });
                                  }}
                                >
                                  Remove from module
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          !window.confirm(
                            currentAsset.archived
                              ? "Restore this video for future versions?"
                              : "Archive this video for future versions? Published lessons keep their original source.",
                          )
                        )
                          return;
                        void action(async () => {
                          await api(
                            "/api/admin/course-media/" +
                              encodeURIComponent(currentAsset.asset) +
                              "/archive",
                            { archived: !currentAsset.archived },
                          );
                          await refresh();
                          setStatus(
                            currentAsset.archived
                              ? "Video restored."
                              : "Video archived.",
                          );
                        });
                      }}
                    >
                      <Archive size={15} />{" "}
                      {currentAsset.archived
                        ? "Restore video"
                        : "Archive video"}
                    </button>
                  </>
                )}
                {ws.uploads ? (
                  <UploadAsset
                    key={selectedAsset}
                    current={currentAsset}
                    done={async (asset) => {
                      await refresh();
                      setSelectedAsset(asset);
                      setStatus(
                        "Scanned video and captions are ready. Use Add selected video as a lesson to place it in your module.",
                      );
                    }}
                  />
                ) : (
                  <p className="note">
                    Video uploads require a configured private object store and
                    malware scanner.
                  </p>
                )}
              </>
            )}
            {tab === "Learner preview" && (
              <section className="learner-preview">
                <h2>{model.title || "Untitled program"}</h2>
                <p>
                  Pass threshold {model.pass}% ·{" "}
                  {model.kind === "course"
                    ? model.modules.length + " modules"
                    : model.questions.length + " questions"}
                </p>
                {model.kind === "course"
                  ? model.modules.map((mod, i) => (
                      <details key={i} open={i === moduleIndex || undefined}>
                        <summary>
                          Module {i + 1} · {mod.title || "Untitled module"}
                        </summary>
                        <p className="prose">{mod.overview}</p>
                        {mod.lessons.map((l, j) => (
                          <details key={j}>
                            <summary>
                              {j + 1}. {l.title || "Untitled lesson"}
                            </summary>
                            <p>{l.description}</p>
                            {l.asset ? (
                              <>
                                <VideoPreview asset={l.asset} />
                                {ws.assets.find((a) => a.asset === l.asset)
                                  ?.sample && (
                                  <small>Demonstration video</small>
                                )}
                              </>
                            ) : (
                              <p>Select a video to preview this lesson.</p>
                            )}
                            <details>
                              <summary>Transcript</summary>
                              <p className="prose">
                                {l.transcript || "No transcript yet."}
                              </p>
                            </details>
                          </details>
                        ))}
                        <p>{mod.quiz.length} module quiz questions</p>
                      </details>
                    ))
                  : model.questions.map((q, i) => (
                      <fieldset key={i}>
                        <legend>
                          {i + 1}. {q.prompt || "Untitled question"}
                        </legend>
                        {q.options.map((o, j) => (
                          <div key={j}>{o || "Empty option"}</div>
                        ))}
                      </fieldset>
                    ))}
              </section>
            )}
          </fieldset>
          <div className="editor-actions">
            {!archived && (
              <button
                type="button"
                disabled={isBusy || programArchived}
                onClick={() =>
                  void action(async () => {
                    const d = await persist();
                    await refresh();
                    setStatus("Draft saved. Revision " + d.revision + ".");
                  })
                }
              >
                <Save size={16} /> Save draft
              </button>
            )}
            {!archived && (
              <button
                className="primary"
                type="button"
                disabled={isBusy || programArchived}
                onClick={() => changeDraft("publish")}
              >
                Publish new version
              </button>
            )}
            {record && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => changeDraft(archived ? "restore" : "archive")}
              >
                {archived ? "Restore draft" : "Archive draft"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
