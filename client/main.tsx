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
import { LearningCampus } from "./lms";
import { Learning } from "./training";
import { Admin } from "./manage";
import "./style.css";
import "./workspace.css";
import { Navigation, nav } from "./navigation";
import { Settings, usePrefs } from "./preferences";
import { Dashboard } from "./journey";
import { Library, Reader } from "./editorial";
import { Trends } from "./trends";
import "./experience.css";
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
                <option value="bianca">Bianca Saunar · Administrator</option>
                <option value="trainer">Sam Lee · Administrator</option>
                <option value="editor">Jo Tan · Administrator</option>
                <option value="reviewer">Morgan Cruz · Administrator</option>
                <option value="system">Drew Park · Administrator</option>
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
  const [prefs, savePrefs] = usePrefs(
    (h?.person as { id?: string } | undefined)?.id,
  );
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
      .filter((a) => prefs.training && !a.completed)
      .map((a) => ({
        title: a.title,
        meta: "Due " + date(a.due),
        href: "#learn/" + a.id,
      })),
    ...h.docs
      .filter(
        (d) =>
          (prefs.announcements && d.kind === "announcement") ||
          (d.needs_ack && !d.acknowledged),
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
      <Navigation
        h={h}
        path={path}
        panel={(p) => {
          Q("");
          F(p);
        }}
      />
      <div className="workspace">
        <main id="main" tabIndex={-1} className="content" key={path}>
          {page === "settings" ? (
            <Settings
              h={h}
              prefs={prefs}
              save={savePrefs}
              theme={theme}
              T={T}
            />
          ) : page === "analytics" &&
            h.person.roles.some((r) => r === "admin" || r === "auditor") ? (
            <>
              <Intro title="Compliance analytics" />
              <Trends />
            </>
          ) : page === "home" ? (
            <Dashboard h={h} />
          ) : page === "learn" ? (
            <Learning id={id} reload={reload} />
          ) : page === "read" ? (
            <Reader id={id} h={h} reload={reload} />
          ) : page === "training" ? (
            <LearningCampus h={h} />
          ) : ["assessments"].includes(page) ? (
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
          {(h as Home & { brand?: string }).brand || "iSupport Worldwide"}{" "}
          <span>
            {local ? "Local development · Sample content" : "iSecure Hub"}
          </span>
        </footer>
      </div>
      {panel && (
        <Modal title={panel} close={() => F("")}>
          {panel === "Account" ? (
            <>
              <h3>{h.person.name}</h3>
              <p>{h.person.roles.join(", ") || "Employee"}</p>
              <a className="result" href="#settings" onClick={() => F("")}>
                Settings
              </a>{" "}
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
