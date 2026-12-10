import { useEffect, useRef, useState } from "react";
import {
  PlayCircle,
  LockKeyhole,
  CheckCircle2,
  ClipboardCheck,
  CalendarDays,
  ChevronLeft,
  Medal,
} from "lucide-react";
import {
  api,
  date,
  progress,
  type Detail,
  type Lesson,
  type Module,
} from "./types";
import { Empty, Intro, Modal } from "./ui";
type Attempt = {
  id: string;
  items: {
    id: string;
    prompt: string;
    options: { id: string; text: string }[];
  }[];
};
function Player({
  eid,
  l,
  refresh,
  close,
}: {
  eid: string;
  l: Lesson;
  refresh: () => Promise<void>;
  close: () => void;
}) {
  const [text, T] = useState(""),
    [err, E] = useState(""),
    [watched, W] = useState(l.watched),
    [complete, C] = useState(l.completed);
  const media = useRef<HTMLVideoElement>(null),
    chain = useRef(Promise.resolve()),
    last = useRef(0),
    marked = useRef(l.completed);
  const [metadata, setMetadata] = useState({ description: "", sample: false });
  const route = "/api/enroll/" + eid + "/lesson/" + l.id;
  useEffect(() => {
    api<{ transcript: string; description: string; sample: boolean }>(route)
      .then((v) => {
        T(v.transcript);
        setMetadata(v);
      })
      .catch((e) => E(e.message));
  }, [route]);
  function send(begin = false) {
    const player = media.current;
    if (!player) return;
    const position = player.currentTime;
    last.current = position;
    chain.current = chain.current
      .then(async () => {
        const v = await api<{ watched: number; completed: boolean }>(
          route + "/progress",
          { position, begin },
        );
        W(v.watched);
        C(v.completed);
        if (v.completed && !marked.current) {
          marked.current = true;
          await refresh();
        }
        if (
          !begin &&
          !v.completed &&
          position - v.watched > 2 &&
          media.current
        ) {
          media.current.currentTime = v.watched;
        }
      })
      .catch((e) => E(e.message));
  }
  return (
    <Modal title={l.title} close={close}>
      {metadata.sample && <p className="note">Demonstration video</p>}
      {metadata.description && <p>{metadata.description}</p>}
      <video
        ref={media}
        controls
        preload="metadata"
        playsInline
        src={route + "/video"}
        onLoadedMetadata={() => {
          if (media.current)
            media.current.currentTime = l.completed ? 0 : l.watched;
        }}
        onPlay={() => send(true)}
        onPause={() => send()}
        onEnded={() => send()}
        onTimeUpdate={() => {
          const p = media.current;
          if (p && !p.paused && p.currentTime - last.current >= 4) send();
        }}
        onError={() =>
          E(
            "The lesson video could not be loaded. Reopen the lesson or contact your training administrator.",
          )
        }
      >
        <track
          kind="captions"
          srcLang="en"
          label="English"
          src={route + "/captions"}
        />
      </video>
      <p role="status">
        {complete
          ? "Lesson complete"
          : Math.floor(watched) + " of " + l.seconds + " seconds recorded"}
      </p>
      {err && <p role="alert">{err}</p>}
      <details>
        <summary>Read transcript</summary>
        <p className="prose">{text}</p>
      </details>
      <button
        className="primary"
        onClick={async () => {
          media.current?.pause();
          await chain.current;
          await refresh().catch((e) => E(e.message));
          close();
        }}
      >
        Return to learning path
      </button>
    </Modal>
  );
}
export function Learning({
  id,
  reload,
}: {
  id: string;
  reload: () => Promise<void>;
}) {
  const [data, D] = useState<Detail | null>(null),
    [err, E] = useState(""),
    [lesson, L] = useState<Lesson | null>(null),
    [quiz, Q] = useState<Attempt | null>(null),
    [answers, A] = useState<Record<string, string>>({}),
    [result, R] = useState(""),
    [busy, B] = useState(false);
  const route = "/api/enroll/" + id;
  const refresh = async () => {
    D(await api<Detail>(route));
    await reload();
  };
  useEffect(() => {
    api<Detail>(route)
      .then(D)
      .catch((e) => E(e.message));
  }, [route]);
  const milestone = window.location.hash.split("/")[2];
  const readyToFocus = Boolean(data);
  useEffect(() => {
    if (!readyToFocus || !milestone) return;
    document.getElementById("milestone-" + milestone)?.focus();
  }, [readyToFocus, milestone]);
  async function open(scope: string) {
    E("");
    R("");
    B(true);
    try {
      Q(await api<Attempt>(route + "/quiz/" + scope, {}));
      A({});
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  async function submit() {
    if (!quiz) return;
    B(true);
    E("");
    try {
      const r = await api<{ passed: boolean; score: number }>(
        route + "/submit/" + quiz.id,
        { answers },
      );
      R(
        (r.passed ? "Passed" : "More practice needed") +
          " · " +
          r.score +
          "%." +
          (r.passed
            ? " Your learning record has been updated."
            : " Review the lesson material before your next attempt."),
      );
      Q(null);
      await refresh();
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  if (!data) return <p role="status">{err || "Loading assignment…"}</p>;
  const { assignment: a, modules } = data;
  return (
    <>
      <a
        className="back"
        href={a.kind === "course" ? "#training" : "#assessments"}
      >
        <ChevronLeft size={16} />{" "}
        {a.kind === "course" ? "My Training" : "Assessments"}
      </a>
      <Intro
        title={a.title}
        desc={"Version " + a.revision + " · Due " + date(a.due)}
      />
      <div className="card path-progress">
        <div className="row between">
          <h3>Assignment progress</h3>
          <b>{progress(a)}%</b>
        </div>
        <progress
          max={100}
          value={progress(a)}
          aria-label="Assignment progress"
        />
      </div>
      {result && (
        <p className="note" role="status">
          {result}
        </p>
      )}
      {!quiz && err && <p role="alert">{err}</p>}
      {modules.map((m: Module) => (
        <details
          className="module"
          key={m.id}
          open={m.id === milestone || (m.unlocked && !m.passed)}
        >
          <summary id={"milestone-" + m.id}>
            <span className={"module-number " + (m.passed ? "passed" : "")}>
              {m.passed ? (
                <CheckCircle2 />
              ) : (
                String(m.position).padStart(2, "0")
              )}
            </span>
            <span>
              <small>Module {m.position}</small>
              <strong>{m.title}</strong>
            </span>
            {!m.unlocked && <LockKeyhole size={18} />}
          </summary>
          <div className="module-inner">
            <p>{m.overview}</p>
            {m.lessons.map((l) => (
              <button
                key={l.id}
                disabled={!m.unlocked}
                className="lesson"
                onClick={() => L(l)}
              >
                {l.completed ? <CheckCircle2 /> : <PlayCircle />}
                <span>{l.title}</span>
                <small>{Math.ceil(l.seconds / 60)} min</small>
              </button>
            ))}
            <div className="quizline">
              <div>
                <strong>Module quiz</strong>
                <small>
                  {m.question_count} questions · {a.pass}% to pass
                  {m.question_count === 2 && a.pass > 50
                    ? " · Both answers must be correct."
                    : ""}
                </small>
              </div>
              <button
                disabled={
                  busy ||
                  m.passed ||
                  !m.unlocked ||
                  !m.lessons.every((l) => l.completed)
                }
                onClick={() => open(m.id)}
              >
                {m.passed ? "Passed" : "Open quiz"}
              </button>
            </div>
          </div>
        </details>
      ))}
      <section id="milestone-final" tabIndex={-1} className="card text-card">
        <ClipboardCheck />
        <h2>
          {a.kind === "course" ? "Final examination" : "Knowledge assessment"}
        </h2>
        <p>
          Pass at {a.pass}% · Up to {a.tries} attempts · Retake cooldown{" "}
          {a.cooldown} min
        </p>
        <button
          className="primary"
          disabled={busy || !!a.completed || !modules.every((m) => m.passed)}
          onClick={() => open("final")}
        >
          {a.completed ? "Completed" : "Begin assessment"}
        </button>
        {a.completed && a.kind === "course" && (
          <a className="inline-link" href="#achievements">
            View achievement
          </a>
        )}
      </section>
      <div className="section-head">
        <h2>Attempt history</h2>
      </div>
      {data.attempts.length ? (
        <div className="card table-scroll">
          <table>
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Result</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {data.attempts.map((v) => (
                <tr key={v.id}>
                  <td>
                    {v.scope === "final"
                      ? a.kind === "course"
                        ? "Final examination"
                        : "Standalone assessment"
                      : modules.find((m) => m.id === v.scope)?.title}
                  </td>
                  <td>
                    {v.submitted
                      ? v.passed
                        ? "Passed"
                        : "Needs practice"
                      : "In progress"}
                  </td>
                  <td>{v.submitted ? v.score + "%" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>Your attempts will appear here after you start a quiz.</Empty>
      )}
      {lesson && (
        <Player eid={id} l={lesson} refresh={refresh} close={() => L(null)} />
      )}
      {quiz && (
        <Modal title="Assessment attempt" close={() => Q(null)}>
          <p>
            {quiz.items.length} questions · {a.pass}% to pass
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {quiz.items.map((q, i) => (
              <fieldset key={q.id}>
                <legend>
                  {i + 1}. {q.prompt}
                </legend>
                {q.options.map((o) => (
                  <label className="choice" key={o.id}>
                    <input
                      required
                      type="radio"
                      name={q.id}
                      checked={answers[q.id] === o.id}
                      onChange={() => A({ ...answers, [q.id]: o.id })}
                    />
                    {o.text}
                  </label>
                ))}
              </fieldset>
            ))}
            {err && <p role="alert">{err}</p>}
            <button className="primary" disabled={busy}>
              Submit answers
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
