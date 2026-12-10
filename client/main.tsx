import React, { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  BookOpen,
  ClipboardCheck,
  Files,
  LibraryBig,
  Megaphone,
  Medal,
  LifeBuoy,
  Settings2,
  Bell,
  Search,
  Menu,
  Sun,
  Moon,
  Monitor,
  LogOut,
  Clock3,
  CalendarDays,
  Layers3,
  Play,
  ShieldCheck,
  Lightbulb,
  PanelLeftClose,
  CheckCheck,
  GraduationCap,
  ChevronRight,
  UserRound,
  LockKeyhole,
  ExternalLink,
  BookMarked,
  SlidersHorizontal,
} from "lucide-react";
import {
  api,
  date,
  go,
  progress,
  type Home,
  type Doc,
  type Assignment,
} from "./types";
import { Brand, Emblem, Art, Empty, Intro, Modal } from "./ui";
import { Learning } from "./training";
import { Admin } from "./manage";
import "./style.css";
const nav = [
  ["home", "Home", House],
  ["training", "My Training", BookOpen],
  ["assessments", "Assessments", ClipboardCheck],
  ["policies", "Policies & Guidelines", Files],
  ["knowledge", "Knowledge Hub", LibraryBig],
  ["announcements", "Announcements", Megaphone],
  ["achievements", "My Achievements", Medal],
  ["help", "Help & Security Reporting", LifeBuoy],
] as const;
function Login({
  local,
  onLogin,
  expired,
}: {
  local: boolean;
  onLogin: () => Promise<void>;
  expired: boolean;
}) {
  const [account, setAccount] = useState("employee"),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (local) {
        await api("/auth/demo", { account });
        await onLogin();
      } else location.assign("/auth/login");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <section className="login-art">
        <Brand />
        <div className="login-copy">
          <div className="eyebrow">iSupport Worldwide</div>
          <h1>
            Think.
            <br />
            Spot.
            <br />
            <em>Secure.</em>
          </h1>
          <p>
            Every employee plays a role in protecting our people, clients, and
            information.
          </p>
        </div>
        <Emblem />
        <span className="login-foot">
          <ShieldCheck size={17} /> Employee security awareness
        </span>
      </section>
      <section className="login-form">
        <div className="square">
          <LockKeyhole />
        </div>
        <h2>Welcome to iSecure Hub</h2>
        <p>
          Sign in to access your learning, policies, and security resources.
        </p>
        {expired && (
          <p role="status">
            Your session has ended. Sign in again to continue.
          </p>
        )}
        <form onSubmit={submit}>
          {local && (
            <label>
              Development sample account
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              >
                <option value="employee">Alex Rivera · Employee</option>
                <option value="trainer">
                  Sam Lee · Training administrator
                </option>
                <option value="editor">Jo Tan · Content editor</option>
                <option value="reviewer">
                  Morgan Cruz · Security & compliance
                </option>
                <option value="system">Drew Park · System administrator</option>
              </select>
            </label>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? "Signing in…"
              : local
                ? "Enter development workspace"
                : "Sign in with Microsoft"}
          </button>
        </form>
        {local && <small>Local development · Demonstration content</small>}
        {err && <p role="alert">{err}</p>}
      </section>
    </main>
  );
}
function Card({ a }: { a: Assignment }) {
  return (
    <a className="card course-card" href={"#learn/" + a.id}>
      <span className="square">
        <GraduationCap />
      </span>
      <div>
        <h3>{a.title}</h3>
        <p>
          Version {a.revision} · Due {date(a.due)}
        </p>
        <progress
          max={100}
          value={progress(a)}
          aria-label="Assignment progress"
        />
      </div>
      <ChevronRight size={18} />
    </a>
  );
}
function Dashboard({ h }: { h: Home }) {
  const courses = h.enrollments.filter((a) => a.kind === "course"),
    a = courses.find((a) => !a.completed) ?? courses[0],
    checks = h.enrollments.filter(
      (a) => a.kind === "assessment" && !a.completed,
    ).length,
    tips = h.docs.filter((d) => d.kind === "tip"),
    tip = tips[Math.floor(Date.now() / 86400000) % tips.length],
    news = h.docs.find((d) => d.kind === "announcement");
  return (
    <>
      <Intro
        title={"Welcome back, " + h.person.name.split(" ")[0] + "."}
        desc="Your security awareness workspace."
      />
      <div className="hero">
        <div className="hero-copy">
          <span className="hero-tag">
            <span /> {a ? "Assigned learning path" : "Employee learning"}
          </span>
          <h2>{a?.title ?? "My training"}</h2>
          <p>
            {a ? (
              <>
                <Layers3 size={16} />
                {a.modules} modules <span>·</span> {a.lessons} lessons
              </>
            ) : (
              "View your training assignments and progress."
            )}
          </p>
          <div className="hero-act">
            <a className="primary" href={a ? "#learn/" + a.id : "#training"}>
              <Play size={15} fill="currentColor" />
              {a?.completed
                ? "Review learning"
                : a?.started
                  ? "Continue learning"
                  : "Start learning"}
            </a>
            {a && (
              <span>
                <CalendarDays size={15} /> Due {date(a.due)}
              </span>
            )}
          </div>
        </div>
        <Emblem />
      </div>
      <div className="section-head">
        <h2>My learning overview</h2>
      </div>
      <div className="stats">
        {[
          [BookOpen, "Assigned training", courses.length, "training"],
          [ClipboardCheck, "Assessments due", checks, "assessments"],
          [Medal, "Badges earned", h.certificates.length, "achievements"],
        ].map(([Icon, label, n, target], i) => {
          const I = Icon as typeof BookOpen;
          return (
            <a className="card stat" key={i} href={"#" + target}>
              <span className={"square s" + i}>
                <I />
              </span>
              <div>
                <b>{String(n).padStart(2, "0")}</b>
                <small>{String(label)}</small>
              </div>
            </a>
          );
        })}
      </div>
      <div className="dash-grid">
        <section>
          <div className="section-head">
            <h2>Knowledge Hub</h2>
            <a href="#knowledge">View all</a>
          </div>
          <div className="articles">
            {h.docs
              .filter((d) => d.kind === "article")
              .slice(0, 2)
              .map((d, i) => (
                <a key={d.id} href={"#read/" + d.id} className="article card">
                  <Art variant={i} />
                  <div>
                    <small className="category">{d.category}</small>
                    <h3>{d.title}</h3>
                    <p>{d.summary}</p>
                  </div>
                </a>
              ))}
            {!h.docs.some((d) => d.kind === "article") && (
              <Empty>No published articles yet.</Empty>
            )}
          </div>
        </section>
        <section>
          <div className="section-head">
            <h2>Noticeboard</h2>
          </div>
          <div className="card notice">
            {news && (
              <a href={"#read/" + news.id}>
                <Megaphone />
                <small className="category">Announcement</small>
                <h3>{news.title}</h3>
                <p>{news.summary}</p>
              </a>
            )}
            {tip && (
              <a href={"#read/" + tip.id}>
                <Lightbulb />
                <small className="category">Awareness tip</small>
                <p>{tip.summary}</p>
              </a>
            )}
            {!tip && !news && <p>No current notices.</p>}
          </div>
        </section>
      </div>
    </>
  );
}
function Library({ h, kind }: { h: Home; kind: string }) {
  const [q, Q] = useState(""),
    [cat, C] = useState("");
  const all = h.docs.filter((d) => d.kind === kind);
  const list = all.filter(
    (d) =>
      (!cat || d.category === cat) &&
      (d.title + " " + d.summary).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <Intro
        title={
          kind === "policy"
            ? "Policies & Guidelines"
            : kind === "article"
              ? "Knowledge Hub"
              : "Announcements"
        }
      />
      <div className="toolbar">
        <label className="searchbox">
          <Search size={18} />
          <input
            aria-label="Search publications"
            placeholder="Search by title or keyword"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter category"
          value={cat}
          onChange={(e) => C(e.target.value)}
        >
          <option value="">All categories</option>
          {[...new Set(all.map((d) => d.category))].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <div className="articles library">
        {list.map((d, i) => (
          <a href={"#read/" + d.id} key={d.id} className="card article">
            {kind === "article" && <Art variant={i} />}
            <div>
              <small className="category">{d.category}</small>
              <h3>{d.title}</h3>
              <p>{d.summary}</p>
              <small>
                Version {d.revision} · {date(d.publish_at)}
                {d.needs_ack
                  ? d.acknowledged
                    ? " · Acknowledged"
                    : " · Acknowledgment due"
                  : ""}
              </small>
            </div>
          </a>
        ))}
      </div>
      {!list.length && <Empty>No matching publications.</Empty>}
    </>
  );
}
function Reader({ id, reload }: { id: string; reload: () => Promise<void> }) {
  const [d, D] = useState<Doc | null>(null),
    [err, E] = useState("");
  useEffect(() => {
    api<Doc>("/api/content/" + id)
      .then(D)
      .catch((e) => E(e.message));
  }, [id]);
  if (!d) return <p role="status">{err || "Loading publication…"}</p>;
  return (
    <article className="reader">
      <small className="category">{d.category}</small>
      <Intro title={d.title} desc={d.summary} />
      <div className="byline">
        {d.owner_name} · {date(d.publish_at)} · Version {d.revision} ·{" "}
        {d.classification}
      </div>
      <div className="prose">{d.body}</div>
      {d.reference && (
        <p>
          <a href={d.reference} target="_blank" rel="noreferrer">
            Open approved reference <ExternalLink size={14} />
          </a>
        </p>
      )}
      {d.needs_ack && (
        <button
          className="primary"
          disabled={d.acknowledged}
          onClick={async () => {
            try {
              await api("/api/content/" + id + "/acknowledge", {});
              D({ ...d, acknowledged: true });
              await reload();
            } catch (e) {
              E((e as Error).message);
            }
          }}
        >
          {d.acknowledged
            ? "Acknowledgment recorded"
            : "I acknowledge this version"}
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </article>
  );
}
function App() {
  const [h, H] = useState<Home | null>(null),
    [local, L] = useState<boolean | null>(null),
    [ready, R] = useState(false),
    [err, E] = useState(""),
    [expired, Exp] = useState(false);
  const [path, P] = useState(location.hash.slice(1) || "home"),
    [panel, F] = useState(""),
    [menu, M] = useState(false),
    [q, Q] = useState(""),
    [theme, T] = useState(localStorage.getItem("isecure-theme") || "system");
  const [page, id] = path.split("/");
  const reload = async () => {
    H(await api<Home>("/api/home"));
    Exp(false);
  };
  useEffect(() => {
    const fn = () => {
      P(location.hash.slice(1) || "home");
      F("");
      M(false);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.getElementById("main")?.focus());
    };
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  useEffect(() => {
    let mounted = true;
    api<{ local: boolean }>("/auth/mode")
      .then(async (mode) => {
        if (mounted) L(mode.local);
        const r = await fetch("/api/home");
        if (r.ok) {
          const v = await r.json();
          if (mounted) H(v);
        } else if (r.status !== 401)
          throw Error("Unable to load your workspace.");
      })
      .catch((e) => E(e.message))
      .finally(() => R(true));
    const fn = () => {
      H(null);
      Exp(true);
      F("");
    };
    window.addEventListener("expired", fn);
    return () => {
      mounted = false;
      window.removeEventListener("expired", fn);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("isecure-theme", theme);
  }, [theme]);
  if (!ready || local === null || err)
    return (
      <main className="splash">
        <Brand />
        <p role="status">{err || "Opening your workspace…"}</p>
        {err && <button onClick={() => location.reload()}>Try again</button>}
      </main>
    );
  if (!h) return <Login local={local} onLogin={reload} expired={expired} />;
  const label =
    nav.find((n) => n[0] === page)?.[1] ??
    (
      {
        learn: "Learning workspace",
        read: "Publication",
        admin: "Administration",
      } as Record<string, string>
    )[page] ??
    "Workspace";
  const alerts = [
    ...h.enrollments
      .filter((a) => !a.completed)
      .map((a) => ({
        title: a.title,
        meta: "Due " + date(a.due),
        href: "#learn/" + a.id,
      })),
    ...h.docs
      .filter(
        (d) => d.kind === "announcement" || (d.needs_ack && !d.acknowledged),
      )
      .map((d) => ({
        title: d.title,
        meta: d.kind === "policy" ? "Acknowledgment due" : "Announcement",
        href: "#read/" + d.id,
      })),
  ];
  const search = [
    ...h.docs.map((d) => ({
      title: d.title,
      meta: d.category,
      href: "#read/" + d.id,
    })),
    ...h.enrollments.map((a) => ({
      title: a.title,
      meta: a.kind,
      href: "#learn/" + a.id,
    })),
  ].filter((v) => v.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="shell">
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      {menu && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => M(false)}
        />
      )}
      <aside className={menu ? "open" : ""}>
        <a href="#home" className="brand-link">
          <Brand />
        </a>
        <div className="org">iSupport Worldwide</div>
        <div className="nav-caption">Workspace</div>
        <nav>
          {nav.map(([key, title, I]) => (
            <a
              key={key}
              aria-current={page === key ? "page" : undefined}
              href={"#" + key}
              className={page === key ? "selected" : ""}
            >
              <I size={18} />
              {title}
            </a>
          ))}
        </nav>
        {!!h.person.roles.length && (
          <div className="admin-link">
            <a href="#admin">
              <SlidersHorizontal size={18} />
              Administration
            </a>
          </div>
        )}
        <div className="sidebar-bottom">
          <ShieldCheck size={18} />
          <span>Think. Spot. Secure.</span>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <button
            className="icon mobile"
            onClick={() => M(!menu)}
            aria-label="Toggle navigation"
          >
            <Menu />
          </button>
          <span className="crumb">
            Workspace <ChevronRight size={14} /> <strong>{label}</strong>
          </span>
          <div className="tools">
            <button
              className="search-launch"
              aria-label="Search workspace"
              onClick={() => {
                Q("");
                F("Search workspace");
              }}
            >
              <Search size={17} />
              <span>Search workspace</span>
            </button>
            <button
              className="icon"
              aria-label="Notifications"
              onClick={() => F("Notifications")}
            >
              <Bell size={19} />
            </button>
            <button
              className="avatar"
              aria-label="Account and appearance"
              onClick={() => F("Account and appearance")}
            >
              {h.person.name
                .split(" ")
                .map((s) => s[0])
                .join("")}
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="content" key={path}>
          {page === "home" ? (
            <Dashboard h={h} />
          ) : page === "learn" ? (
            <Learning id={id} reload={reload} />
          ) : page === "read" ? (
            <Reader id={id} reload={reload} />
          ) : ["training", "assessments"].includes(page) ? (
            <>
              <Intro title={label} />
              <div className="stack">
                {h.enrollments
                  .filter(
                    (a) =>
                      a.kind ===
                      (page === "training" ? "course" : "assessment"),
                  )
                  .map((a) => (
                    <Card key={a.id} a={a} />
                  ))}
                {!h.enrollments.some(
                  (a) =>
                    a.kind === (page === "training" ? "course" : "assessment"),
                ) && <Empty>No assignments yet.</Empty>}
              </div>
            </>
          ) : ["policies", "knowledge", "announcements"].includes(page) ? (
            <Library
              h={h}
              kind={
                page === "policies"
                  ? "policy"
                  : page === "knowledge"
                    ? "article"
                    : "announcement"
              }
            />
          ) : page === "achievements" ? (
            <>
              <Intro title={label} />
              {h.certificates.length ? (
                h.certificates.map((c) => (
                  <article className="card certificate" key={c.id}>
                    <Medal size={46} />
                    <h2>{c.title}</h2>
                    <h3>{c.holder}</h3>
                    <p>
                      Completed {date(c.issued)} · Version {c.revision} · Final
                      score {c.score}%
                    </p>
                    <small>Certificate {c.id}</small>
                    <p>
                      <a
                        className="button"
                        href={"/api/certificates/" + c.id + "/pdf"}
                      >
                        Download certificate
                      </a>
                    </p>
                  </article>
                ))
              ) : (
                <Empty>
                  Pass your final examination to earn your first training badge.
                </Empty>
              )}
            </>
          ) : page === "admin" ? (
            <Admin h={h} reload={reload} />
          ) : page === "help" ? (
            <>
              <Intro title="Help & Security Reporting" />
              <div className="card text-card">
                <LifeBuoy />
                <h2>Report a security incident</h2>
                <p>
                  Use Lighthouse to report suspicious messages, unauthorized
                  access, lost devices, or accidental information disclosure.
                </p>
                {h.lighthouse ? (
                  <a
                    className="primary"
                    href={h.lighthouse}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open Lighthouse <ExternalLink size={16} />
                  </a>
                ) : (
                  <p className="note">
                    The Lighthouse link has yet to be configured. Use your
                    organization’s established reporting channel.
                  </p>
                )}
              </div>
            </>
          ) : (
            <Empty>
              Page unavailable. <a href="#home">Return home</a>
            </Empty>
          )}
        </main>
        <footer>
          iSupport Worldwide{" "}
          <span>
            {local ? "Local development · Sample content" : "iSecure Hub"}
          </span>
        </footer>
      </div>
      {panel && (
        <Modal title={panel} close={() => F("")}>
          {panel === "Account and appearance" ? (
            <>
              <h3>{h.person.name}</h3>
              <p>{h.person.roles.join(", ") || "Employee"}</p>
              <label>
                Appearance
                <select value={theme} onChange={(e) => T(e.target.value)}>
                  <option value="system">System preference</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <button
                onClick={async () => {
                  try {
                    await api("/auth/logout", {});
                    H(null);
                    F("");
                    go("home");
                  } catch (e) {
                    E((e as Error).message);
                  }
                }}
              >
                <LogOut size={16} />
                Sign out
              </button>
            </>
          ) : (
            <>
              {panel === "Search workspace" && (
                <label>
                  Search your assigned learning and publications
                  <input
                    autoFocus
                    value={q}
                    onChange={(e) => Q(e.target.value)}
                  />
                </label>
              )}
              {(panel === "Notifications" ? alerts : search).map((v) => (
                <a
                  className="result"
                  href={v.href}
                  onClick={() => F("")}
                  key={v.href}
                >
                  <strong>{v.title}</strong>
                  <small>{v.meta}</small>
                </a>
              ))}
              {!(panel === "Notifications" ? alerts : search).length && (
                <Empty>No items to show.</Empty>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
class Boundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="splash">
        <h1>Workspace unavailable</h1>
        <button onClick={() => location.reload()}>Reload workspace</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>,
);
