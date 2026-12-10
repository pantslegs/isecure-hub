import { useState, useEffect, type FormEvent } from "react";
import {
  Plus,
  Download,
  Printer,
  CalendarClock,
  ClipboardList,
  UsersRound,
} from "lucide-react";
import { api, date, type Home, type Doc } from "./types";
import { Charts, type Metrics } from "./charts";
import { VersionForm } from "./builder";
import { Roster } from "./roster";
import { Empty, Intro, Modal } from "./ui";
interface Version {
  id: string;
  title: string;
  revision: number;
  kind: string;
  program: string;
}
interface AdminData {
  media: { asset: string; title: string; seconds: number }[];
  uploads: boolean;
  departments: { id: string; name: string }[];
  people: {
    id: string;
    name: string;
    active: boolean;
    department: string;
    roles?: string[];
  }[];
  versions: Version[];
  publications: (Doc & {
    family: string;
    author: string;
    department: string | null;
    expires: string | null;
  })[];
  audit: {
    id: string;
    at: string;
    action: string;
    target: string;
    actor: string;
  }[];
  hosts: string[];
}
interface Report {
  metrics: Metrics;
  eligible: number;
  assigned: number;
  completed: number;
  overdue: number;
  generated: string;
  rows: {
    id: string;
    employee: string;
    department: string;
    title: string;
    revision: number;
    status: string;
    first_score: number | null;
    best_score: number | null;
  }[];
}
const manila = (v: FormDataEntryValue | null) =>
  new Date(String(v) + ":00+08:00").toISOString();
function ReportPanel({ data }: { data: AdminData }) {
  const [r, R] = useState<Report | null>(null),
    [query, Q] = useState(""),
    [err, E] = useState("");
  useEffect(() => {
    let active = true;
    api<Report>("/api/admin/report?" + query)
      .then((v) => {
        if (active) R(v);
      })
      .catch((e) => E(e.message));
    return () => {
      active = false;
    };
  }, [query]);
  return (
    <>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            s = new URLSearchParams();
          f.forEach((v, k) => {
            if (v) s.set(k, String(v));
          });
          Q(s.toString());
        }}
      >
        <label>
          Department
          <select name="department">
            <option value="">All departments</option>
            {data.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Program version
          <select name="version">
            <option value="">All versions</option>
            {data.versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title} v{v.revision}
              </option>
            ))}
          </select>
        </label>
        <label>
          Assigned from
          <input type="date" name="from" />
        </label>
        <label>
          Through
          <input type="date" name="to" />
        </label>
        <label>
          Status
          <select name="status">
            <option value="">All statuses</option>
            {["Completed", "Overdue", "In progress", "Not started"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button>Apply filters</button>
      </form>
      {err && <p role="alert">{err}</p>}
      {r && (
        <>
          <div className="stats reportstats">
            {[
              ["Eligible employees", r.eligible],
              ["Assignments", r.assigned],
              ["Completed", r.completed],
              ["Overdue", r.overdue],
            ].map(([l, n]) => (
              <div className="card stat" key={l}>
                <div>
                  <b>{n}</b>
                  <small>{l}</small>
                </div>
              </div>
            ))}
          </div>
          <div className="card text-card">
            <h3>Assignment completion</h3>
            <p>
              {r.completed} of {r.assigned} matching assignments complete (
              {r.assigned ? Math.round((r.completed * 100) / r.assigned) : 0}%).
              Population includes active roster members with assigned work.
            </p>
            <progress
              value={r.completed}
              max={r.assigned || 1}
              aria-label="Assignment completion"
            />
            <small>
              Generated {date(r.generated)} · Assignment dates in Asia/Manila
            </small>
          </div>
          <Charts m={r.metrics} />
          <div className="section-head">
            <h2>Employee reporting</h2>
            <a className="button" href={"/api/admin/report.pdf?" + query}>
              <Download size={16} />
              PDF summary
            </a>
            <a className="button" href={"/api/admin/report.csv?" + query}>
              <Download size={16} />
              Export CSV
            </a>
          </div>
          <div className="card table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Employee",
                    "Assignment",
                    "Status",
                    "First score",
                    "Best score",
                  ].map((l) => (
                    <th key={l}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((v) => (
                  <tr key={v.id}>
                    <td>
                      {v.employee}
                      <small>{v.department}</small>
                    </td>
                    <td>
                      {v.title} v{v.revision}
                    </td>
                    <td>{v.status}</td>
                    <td>{v.first_score ?? "—"}</td>
                    <td>{v.best_score ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!r.rows.length && <Empty>No matching assignments.</Empty>}
          </div>
        </>
      )}
    </>
  );
}
export function Admin({ h, reload }: { h: Home; reload: () => Promise<void> }) {
  const roles = h.person.roles,
    has = (...r: string[]) => r.some((k) => roles.includes(k));
  const tabs = [
    ...(has("compliance", "auditor") ? ["Reporting"] : []),
    ...(has("trainer", "compliance") ? ["Training & assessments"] : []),
    ...(has("editor", "compliance") ? ["Publishing"] : []),
    ...(has("compliance") ? ["Employees"] : []),
    ...(has("system") ? ["Roles"] : []),
    ...(has("compliance", "system", "auditor") ? ["Audit log"] : []),
    ...(has("system") ? ["Settings"] : []),
  ];
  const [tab, T] = useState(tabs[0]),
    [d, D] = useState<AdminData | null>(null),
    [modal, M] = useState(""),
    [msg, S] = useState(""),
    [err, E] = useState(""),
    [busy, B] = useState(false),
    [source, U] = useState<AdminData["publications"][number] | undefined>(),
    [sched, J] = useState("");
  const load = async () => D(await api<AdminData>("/api/admin"));
  useEffect(() => {
    if (tabs.length) load().catch((e) => E(e.message));
  }, []);
  async function act(fn: () => Promise<unknown>, message: string) {
    E("");
    B(true);
    try {
      await fn();
      await load();
      await reload();
      M("");
      S(message);
    } catch (e) {
      E((e as Error).message);
    } finally {
      B(false);
    }
  }
  function open(v: string) {
    E("");
    S("");
    M(v);
  }
  function form(fn: (f: FormData) => Promise<unknown>, message: string) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      act(() => fn(f), message);
    };
  }
  if (!tabs.length)
    return <Empty>Administration requires an authorized role.</Empty>;
  if (!d) return <p>{err || "Loading administration…"}</p>;
  return (
    <>
      <Intro
        title="Administration"
        desc="Manage your security awareness program."
      />
      <div className="tabs">
        {tabs.map((t) => (
          <button
            className={t === tab ? "active" : ""}
            onClick={() => {
              T(t);
              E("");
              S("");
            }}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
      {!modal && err && <p role="alert">{err}</p>}
      {(tab === "Employees" || tab === "Roles") && (
        <Roster
          people={d.people}
          departments={d.departments}
          system={tab === "Roles"}
          refresh={load}
        />
      )}
      {tab === "Reporting" && <ReportPanel data={d} />}
      {tab === "Training & assessments" && (
        <>
          <div className="section-head">
            <h2>Published versions</h2>
            <button className="primary" onClick={() => open("Create version")}>
              <Plus size={17} />
              Create version
            </button>
          </div>
          <details className="card text-card">
            <summary>Private media library</summary>
            <p>
              {d.uploads
                ? "Scanned objects can be referenced in new course versions."
                : "Uploads require configured private storage and malware scanning."}
            </p>
            {d.media.map((m) => (
              <p key={m.asset}>
                {m.title} · {m.seconds}s · <code>{m.asset}</code>
              </p>
            ))}
            {d.uploads && (
              <button onClick={() => open("Upload lesson media")}>
                Upload video and captions
              </button>
            )}
          </details>
          <div className="stack">
            {d.versions.map((v) => (
              <div className="card listrow" key={v.id}>
                <span>
                  <small>
                    {v.kind} · Version {v.revision}
                  </small>
                  <strong>{v.title}</strong>
                </span>
                <div className="actions">
                  <button
                    onClick={() => {
                      J(v.id);
                      open("Configure renewal");
                    }}
                  >
                    Renewal
                  </button>
                  <button
                    onClick={() => {
                      J(v.id);
                      open("Assign learning");
                    }}
                  >
                    Assign
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === "Publishing" && (
        <>
          <div className="section-head">
            <h2>Content revisions</h2>
            <button
              className="primary"
              onClick={() => {
                U(undefined);
                open("Draft publication");
              }}
            >
              <Plus size={16} />
              New draft
            </button>
          </div>
          <div className="stack">
            {d.publications.map((v) => (
              <div className="card listrow" key={v.id}>
                <span>
                  <small>
                    {v.kind} · v{v.revision} · {v.status}
                  </small>
                  <strong>{v.title}</strong>
                </span>
                <div className="actions">
                  <button
                    onClick={() => {
                      U(v);
                      open("Preview revision");
                    }}
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => {
                      U(v);
                      open("Draft publication");
                    }}
                  >
                    Revise
                  </button>
                  {v.status === "Draft" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(
                          () =>
                            api("/api/admin/content/" + v.id + "/state", {
                              action: "submit",
                            }),
                          "Submitted for review.",
                        )
                      }
                    >
                      Submit
                    </button>
                  )}
                  {has("compliance") && v.status === "Pending Review" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(
                          () =>
                            api("/api/admin/content/" + v.id + "/state", {
                              action: "approve",
                            }),
                          "Revision approved.",
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {has("compliance") && v.status === "Approved" && (
                    <>
                      <button
                        onClick={() =>
                          act(
                            () =>
                              api("/api/admin/content/" + v.id + "/state", {
                                action: "publish",
                              }),
                            "Revision published.",
                          )
                        }
                      >
                        Publish
                      </button>
                      <button
                        onClick={() => {
                          J(v.id);
                          open("Schedule publication");
                        }}
                      >
                        Schedule
                      </button>
                    </>
                  )}
                  {has("compliance") && v.status !== "Archived" && (
                    <button
                      onClick={() => {
                        J(v.id);
                        open("Archive revision");
                      }}
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === "Audit log" && (
        <div className="card table-scroll">
          <table>
            <thead>
              <tr>
                <th>Time (Manila)</th>
                <th>Actor</th>
                <th>Event</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {d.audit.map((a) => (
                <tr key={a.id}>
                  <td>
                    {new Date(a.at).toLocaleString("en-GB", {
                      timeZone: "Asia/Manila",
                    })}
                  </td>
                  <td>{a.actor || "System / anonymous"}</td>
                  <td>{a.action}</td>
                  <td>{a.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === "Settings" && (
        <form
          className="card text-card"
          onSubmit={form(
            (f) => api("/api/admin/lighthouse", { url: f.get("url") }),
            "Reporting destination updated.",
          )}
        >
          <h2>Lighthouse destination</h2>
          <p>Approved hosts: {d.hosts.join(", ") || "No hosts configured"}</p>
          <label>
            Reporting URL
            <input
              name="url"
              type="url"
              required
              defaultValue={h.lighthouse ?? ""}
            />
          </label>
          <button disabled={busy}>Save destination</button>
        </form>
      )}
      {modal && (
        <Modal title={modal} close={() => M("")}>
          {err && <p role="alert">{err}</p>}
          {modal === "Preview revision" && source && (
            <>
              <h3>{source.title}</h3>
              <p>{source.summary}</p>
              <p className="prose">{source.body}</p>
            </>
          )}
          {modal === "Draft publication" && (
            <form
              onSubmit={form(
                (f) =>
                  api("/api/admin/content", {
                    kind: f.get("kind"),
                    title: f.get("title"),
                    summary: f.get("summary"),
                    body: f.get("body"),
                    owner_name: f.get("owner_name"),
                    category: f.get("category"),
                    department: f.get("department") || null,
                    classification: f.get("classification"),
                    reference: f.get("reference") || null,
                    needs_ack: f.has("needs_ack"),
                    pinned: f.has("pinned"),
                    expires: f.get("expires") ? manila(f.get("expires")) : null,
                    previous: source?.id,
                  }),
                "New draft saved.",
              )}
            >
              <label>
                Type
                <select name="kind" defaultValue={source?.kind}>
                  {[
                    "article",
                    "announcement",
                    "tip",
                    ...(has("compliance") ? ["policy"] : []),
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {(["title", "summary", "owner_name", "category"] as const).map(
                (k) => (
                  <label key={k}>
                    {
                      {
                        title: "Title",
                        summary: "Summary",
                        owner_name: "Document owner",
                        category: "Category",
                      }[k]
                    }
                    <input name={k} defaultValue={source?.[k]} required />
                  </label>
                ),
              )}
              <label>
                Body
                <textarea
                  name="body"
                  defaultValue={source?.body}
                  required
                  rows={6}
                />
              </label>
              <label>
                Classification
                <select
                  name="classification"
                  defaultValue={source?.classification}
                >
                  {["Internal", "Public", "Confidential", "Restricted"].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Audience
                <select
                  name="department"
                  defaultValue={source?.department ?? ""}
                >
                  <option value="">All employees</option>
                  {d.departments.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Approved reference URL
                <input
                  name="reference"
                  type="url"
                  defaultValue={source?.reference ?? ""}
                />
              </label>
              <label>
                Expires (Manila, optional)
                <input type="datetime-local" name="expires" />
              </label>
              <label className="choice">
                <input
                  type="checkbox"
                  name="needs_ack"
                  defaultChecked={source?.needs_ack}
                />
                Require policy acknowledgment
              </label>
              <label className="choice">
                <input
                  type="checkbox"
                  name="pinned"
                  defaultChecked={source?.pinned}
                />
                Pin publication
              </label>
              <button disabled={busy} className="primary">
                Save draft
              </button>
            </form>
          )}
          {modal === "Upload lesson media" && (
            <form
              onSubmit={form(async (f) => {
                const file = f.get("video") as File,
                  cap = f.get("captions") as File;
                if (file.size > 16 * 1024 * 1024 || cap.size > 100000)
                  throw Error(
                    "Video limit is 16 MiB and captions limit is 100 KB.",
                  );
                const data = await new Promise<string>((ok, fail) => {
                  const r = new FileReader();
                  r.onload = () => ok(String(r.result).split(",")[1]);
                  r.onerror = () => fail(Error("File read failed."));
                  r.readAsDataURL(file);
                });
                return api("/api/admin/media", {
                  name: file.name,
                  title: f.get("title"),
                  seconds: Number(f.get("seconds")),
                  video: data,
                  captions: await cap.text(),
                });
              }, "Scanned media registered.")}
            >
              <label>
                Asset title
                <input name="title" required />
              </label>
              <label>
                Duration (seconds)
                <input
                  type="number"
                  name="seconds"
                  min="1"
                  max="3600"
                  required
                />
              </label>
              <label>
                Video (WebM, up to 16 MiB)
                <input name="video" type="file" accept=".webm" required />
              </label>
              <label>
                English captions
                <input name="captions" type="file" accept=".vtt" required />
              </label>
              <button className="primary" disabled={busy}>
                Scan and store
              </button>
            </form>
          )}
          {modal === "Create version" && (
            <VersionForm
              versions={d.versions}
              save={(v) =>
                act(() => api("/api/admin/versions", v), "New version created.")
              }
              busy={busy}
            />
          )}
          {modal === "Configure renewal" && (
            <form
              onSubmit={form(
                (f) =>
                  api("/api/admin/renewals", {
                    version: sched,
                    due_days: Number(f.get("days")),
                  }),
                "Renewal schedule saved.",
              )}
            >
              <p>
                When a completion expires, the worker assigns this version
                again. A version validity period is required.
              </p>
              <label>
                Days to complete retraining
                <input
                  name="days"
                  type="number"
                  min="1"
                  max="365"
                  defaultValue="30"
                  required
                />
              </label>
              <button>Save schedule</button>
            </form>
          )}
          {modal === "Assign learning" && (
            <form
              onSubmit={form((f) => {
                const [kind, id] = String(f.get("audience")).split("/");
                return api("/api/admin/assign", {
                  version: sched,
                  [kind]: id,
                  opens: manila(f.get("opens")),
                  due: manila(f.get("due")),
                  closes: f.get("closes") ? manila(f.get("closes")) : undefined,
                });
              }, "Assignment request applied.")}
            >
              <label>
                Employee or department
                <select required name="audience">
                  {d.people
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={"person/" + p.id}>
                        {p.name}
                      </option>
                    ))}
                  {d.departments.map((p) => (
                    <option key={p.id} value={"department/" + p.id}>
                      Department · {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {["opens", "due", "closes"].map((k) => (
                <label key={k}>
                  {k} (Manila){k === "closes" ? " · optional" : ""}
                  <input
                    type="datetime-local"
                    name={k}
                    required={k !== "closes"}
                  />
                </label>
              ))}
              <button disabled={busy} className="primary">
                Assign
              </button>
            </form>
          )}
          {modal === "Schedule publication" && (
            <form
              onSubmit={form(
                (f) =>
                  api("/api/admin/content/" + sched + "/state", {
                    action: "schedule",
                    when: manila(f.get("when")),
                  }),
                "Publication scheduled.",
              )}
            >
              <label>
                Publication time (Asia/Manila)
                <input type="datetime-local" required name="when" />
              </label>
              <button disabled={busy}>Schedule</button>
            </form>
          )}
          {modal === "Archive revision" && (
            <>
              <p>
                Archiving removes this revision from employee view and preserves
                acknowledgment history.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  act(
                    () =>
                      api("/api/admin/content/" + sched + "/state", {
                        action: "archive",
                      }),
                    "Revision archived.",
                  )
                }
              >
                Confirm archive
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
