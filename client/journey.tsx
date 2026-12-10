import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardCheck,
  Compass,
  FileText,
  Flag,
  GraduationCap,
  KeyRound,
  Lightbulb,
  LockKeyhole,
  MailCheck,
  Medal,
  Megaphone,
  Play,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import {
  api,
  date,
  progress,
  type Detail,
  type Home,
  type Assignment,
} from "./types";
import { Art, Empty } from "./ui";
import { PublicationArt } from "./editorial";
import { Trends } from "./trends";
const moduleIcons = [ShieldCheck, FileText, KeyRound, MailCheck, UsersRound];
function AdminOverview({ h }: { h: Home }) {
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    api<{ publications: { status: string }[] }>("/api/admin")
      .then((data) => {
        if (active)
          setPending(
            data.publications.filter((publication) =>
              ["Draft", "Pending Review", "Approved", "Scheduled"].includes(
                publication.status,
              ),
            ).length,
          );
      })
      .catch(() => {
        if (active) setPending(null);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="admin-overview" aria-labelledby="admin-overview-title">
      <div>
        <small className="overline">Administrator overview</small>
        <h2 id="admin-overview-title">Keep the awareness program moving</h2>
        <p>
          {pending === null
            ? "Review training, publishing and employee evidence."
            : pending +
              " content item" +
              (pending === 1 ? " is" : "s are") +
              " awaiting action."}
        </p>
      </div>
      <nav aria-label="Administrator shortcuts">
        <a href="#admin/training">Manage training</a>
        <a href="#admin/content">Review content</a>
        <a href="#admin/reporting">Employee reporting</a>
      </nav>
      <small>
        {h.docs.filter((document) => document.kind === "article").length}{" "}
        current employee articles
      </small>
    </section>
  );
}
function Roadmap({ course }: { course: Assignment }) {
  const [d, D] = useState<Detail | null>(null),
    [error, E] = useState("");
  useEffect(() => {
    let mounted = true;
    api<Detail>("/api/enroll/" + course.id)
      .then((v) => {
        if (mounted) D(v);
      })
      .catch((e) => {
        if (mounted) E(e.message);
      });
    return () => {
      mounted = false;
    };
  }, [course.id]);
  const active = d?.modules.find((m) => m.unlocked && !m.passed),
    next = active?.lessons.find((l) => !l.completed),
    finalOpen = d?.modules.every((m) => m.passed);
  return (
    <section className="journey-panel">
      <div className="section-head">
        <div>
          <span className="overline">
            <Compass size={15} /> Learning journey
          </span>
          <h2>{course.title}</h2>
        </div>
        <a href={"#learn/" + course.id}>View training</a>
      </div>
      {d ? (
        <>
          <ol className="roadmap">
            {d.modules.map((m, i) => {
              const Icon = moduleIcons[i % moduleIcons.length],
                state = m.passed
                  ? "complete"
                  : m.unlocked
                    ? "current"
                    : "locked";
              const label = m.passed
                ? "Quiz passed"
                : m.unlocked
                  ? "In progress"
                  : "Locked";
              const contents = (
                <>
                  <span className="milestone">
                    <Icon size={23} />
                  </span>
                  <small>Module {m.position}</small>
                  <strong>{m.title}</strong>
                  <span className="road-state">
                    {m.passed ? (
                      <Check size={12} />
                    ) : !m.unlocked ? (
                      <LockKeyhole size={12} />
                    ) : (
                      <Play size={12} />
                    )}{" "}
                    {label}
                  </span>
                  <small>
                    {m.lessons.filter((l) => l.completed).length}/
                    {m.lessons.length} lessons
                  </small>
                </>
              );
              return (
                <li className={state} key={m.id}>
                  {m.unlocked ? (
                    <a href={"#learn/" + course.id + "/" + m.id}>{contents}</a>
                  ) : (
                    <div>{contents}</div>
                  )}
                </li>
              );
            })}
            <li
              className={
                course.completed ? "complete" : finalOpen ? "current" : "locked"
              }
            >
              {finalOpen ? (
                <a href={"#learn/" + course.id + "/final"}>
                  <span className="milestone">
                    <Flag />
                  </span>
                  <small>Milestone</small>
                  <strong>Final examination</strong>
                  <span className="road-state">
                    {course.completed ? "Passed" : "Available"}
                  </span>
                </a>
              ) : (
                <div>
                  <span className="milestone">
                    <Flag />
                  </span>
                  <small>Milestone</small>
                  <strong>Final examination</strong>
                  <span className="road-state">
                    <LockKeyhole size={12} /> Locked
                  </span>
                </div>
              )}
            </li>
          </ol>
          {!course.completed && (
            <div className="next-lesson">
              <Play size={16} />
              <span>
                <b>Up next</b>{" "}
                {next?.title ??
                  (active
                    ? "Module " + active.position + " quiz"
                    : "Final examination")}
              </span>
              <a href={"#learn/" + course.id + "/" + (active?.id ?? "final")}>
                Open
              </a>
            </div>
          )}
        </>
      ) : (
        <p role="status">{error || "Loading your saved learning progress…"}</p>
      )}
    </section>
  );
}
function Highlights({ h }: { h: Home }) {
  const slides = [
    ...h.docs
      .filter((d) => d.kind === "announcement" || d.pinned)
      .map((d) => ({
        title: d.title,
        body: d.summary,
        href: "#read/" + d.id,
        label:
          d.kind === "announcement" ? "Announcement" : "Featured " + d.kind,
      })),
    ...h.enrollments
      .filter((a) => !a.completed)
      .map((a) => ({
        title: a.title,
        body: "Due " + date(a.due),
        href: "#learn/" + a.id,
        label: "Upcoming deadline",
      })),
  ];
  const [index, I] = useState(0),
    [paused, Pause] = useState(false),
    [interacting, Interact] = useState(false),
    [reduced, Reduced] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () =>
      Reduced(
        query.matches || document.documentElement.dataset.motion === "reduce",
      );
    sync();
    query.addEventListener("change", sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    return () => {
      query.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    if (paused || interacting || reduced || slides.length < 2) return;
    const timer = setInterval(() => {
      if (!document.hidden) I((v) => (v + 1) % slides.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [paused, interacting, reduced, slides.length]);
  const touch = useRef(0);
  if (!slides.length) return null;
  const selected = index % slides.length,
    v = slides[selected],
    move = (n: number) => I((selected + n + slides.length) % slides.length);
  return (
    <section
      className="highlights"
      onMouseEnter={() => Interact(true)}
      onMouseLeave={() => Interact(false)}
      onFocusCapture={() => Interact(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) Interact(false);
      }}
      aria-label="Announcements and highlights"
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const delta = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(delta) > 45) move(delta < 0 ? 1 : -1);
      }}
    >
      <div className="highlight-stamp">
        <Megaphone size={24} />
      </div>
      <div
        key={selected}
        className="highlight-story"
        aria-live={paused || interacting || reduced ? "polite" : "off"}
      >
        <small>{v.label}</small>
        <a href={v.href}>
          <strong>{v.title}</strong>
        </a>
        <p>{v.body}</p>
      </div>
      {slides.length > 1 && (
        <div className="carousel-controls">
          <button
            type="button"
            onClick={() => Pause(!paused)}
            aria-pressed={paused}
          >
            {paused ? "Resume rotation" : "Pause rotation"}
          </button>
          <button
            className="icon"
            aria-label="Previous highlight"
            onClick={() => move(-1)}
          >
            <ArrowLeft size={16} />
          </button>
          <small>
            {selected + 1} / {slides.length}
          </small>
          <button
            className="icon"
            aria-label="Next highlight"
            onClick={() => move(1)}
          >
            <ArrowRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
export function Dashboard({ h }: { h: Home }) {
  const course =
    h.enrollments.find((a) => a.kind === "course" && !a.completed) ??
    h.enrollments.find((a) => a.kind === "course");
  const articles = h.docs.filter((d) => d.kind === "article"),
    policies = h.docs.filter((d) => d.kind === "policy"),
    tips = h.docs.filter((d) => d.kind === "tip"),
    tip = tips[Math.floor(Date.now() / 604800000) % tips.length];
  return (
    <>
      <section className="journey-hero">
        <div className="journey-hero-copy">
          <div className="overline">
            <Compass size={15} /> Employee learning
          </div>
          <h1>Welcome back, {h.person.name.split(" ")[0]}.</h1>
          <p>
            Build the habits that keep our people, clients, and information
            secure.
          </p>
          {course && (
            <div className="hero-prog">
              <span>{progress(course)}% complete</span>
              <progress
                aria-label="Course completion"
                value={progress(course)}
                max={100}
              />
            </div>
          )}
          <a
            className="primary"
            href={course ? "#learn/" + course.id : "#training"}
          >
            <Play size={15} />
            {course?.completed
              ? "Review learning"
              : course?.started
                ? "Continue learning"
                : course
                  ? "Start learning"
                  : "My Training"}
          </a>
        </div>
        <div className="journey-scene" aria-hidden="true" />
      </section>
      {h.person.roles.some((r) => r === "admin" || r === "auditor") && (
        <section className="home-analytics">
          <div className="section-head">
            <h2>Compliance analytics</h2>
            <a href="#analytics">Open analytics</a>
          </div>
          <Trends compact />
        </section>
      )}
      {h.person.roles.includes("admin") && <AdminOverview h={h} />}
      {course ? (
        <Roadmap course={course} />
      ) : (
        <Empty>No training has been assigned yet.</Empty>
      )}
      <Highlights h={h} />
      <div className="home-columns">
        <section>
          <div className="section-head">
            <h2>Recommended reading</h2>
            <a href="#knowledge">Knowledge Hub</a>
          </div>
          {articles.slice(0, 2).map((d, i) => (
            <a className="reading-row" href={"#read/" + d.id} key={d.id}>
              <PublicationArt d={d} />
              <div>
                <small className="category">{d.category}</small>
                <h3>{d.title}</h3>
                <p>{d.summary}</p>
              </div>
            </a>
          ))}
          {!articles.length && <Empty>No published articles yet.</Empty>}
        </section>
        <section className="weekly">
          <span className="overline">
            <Lightbulb size={16} /> Security tip of the week
          </span>
          {tip ? (
            <>
              <h2>{tip.title}</h2>
              <p>{tip.summary}</p>
              <a href={"#read/" + tip.id}>Read tip</a>
            </>
          ) : (
            <p>No tip published this week.</p>
          )}
        </section>
      </div>
      <div className="home-columns">
        <section>
          <div className="section-head">
            <h2>Policies worth knowing</h2>
            <a href="#policies">All policies</a>
          </div>
          {policies.slice(0, 3).map((d) => (
            <a className="resource-line" key={d.id} href={"#read/" + d.id}>
              <FileText size={19} />
              <strong>{d.title}</strong>
              <small>
                {d.needs_ack && !d.acknowledged
                  ? "Acknowledgment due"
                  : "v" + d.revision}
              </small>
            </a>
          ))}
          {!policies.length && <Empty>No policy references available.</Empty>}
        </section>
        <section>
          <div className="section-head">
            <h2>My achievements</h2>
            <a href="#achievements">View all</a>
          </div>
          {h.certificates[0] ? (
            <a className="resource-line" href="#achievements">
              <Medal />
              <strong>{h.certificates[0].title}</strong>
              <small>{date(h.certificates[0].issued)}</small>
            </a>
          ) : (
            <p className="subtle-block">
              Pass your final examination to earn your first badge.
            </p>
          )}
        </section>
      </div>
      <section>
        <div className="section-head">
          <h2>Explore iSecure Hub</h2>
        </div>
        <div className="explore">
          {[
            [GraduationCap, "My Training", "training"],
            [ClipboardCheck, "Assessments", "assessments"],
            [BookOpen, "Knowledge Hub", "knowledge"],
            [ShieldCheck, "Help & Security Reporting", "help"],
          ].map(([icon, title, href]) => {
            const Icon = icon as typeof BookOpen;
            return (
              <a href={"#" + href} key={String(href)}>
                <Icon size={20} />
                {String(title)}
                <ChevronRight size={15} />
              </a>
            );
          })}
        </div>
      </section>
    </>
  );
}
