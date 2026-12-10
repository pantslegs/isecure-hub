import { useState } from "react";
import {
  BookOpen,
  Medal,
  Play,
  CheckCircle2,
  CalendarDays,
} from "lucide-react";
import { date, progress, type Home } from "./types";
import { Intro, Empty } from "./ui";
export function LearningCampus({ h }: { h: Home }) {
  const [filter, F] = useState("active");
  const courses = h.enrollments.filter((a) => a.kind === "course");
  const shown = courses.filter(
    (a) =>
      filter === "all" ||
      (filter === "completed" ? !!a.completed : !a.completed),
  );
  return (
    <>
      <Intro
        title="My learning"
        desc="Build your security skills, continue your courses and celebrate your progress."
      />
      <section className="campus-banner">
        <BookOpen size={38} />
        <div>
          <h2>Your learning journey</h2>
          <p>
            {courses.filter((a) => a.completed).length} of {courses.length}{" "}
            courses completed · {h.certificates.length} achievements earned
          </p>
        </div>
        <a href="#assessments" className="button">
          Assigned assessments
        </a>
      </section>
      <div className="section-head">
        <h2>My courses</h2>
        <div className="tabs" role="group" aria-label="Course status">
          {[
            ["active", "In progress"],
            ["completed", "Completed"],
            ["all", "All courses"],
          ].map(([k, title]) => (
            <button
              key={k}
              aria-pressed={filter === k}
              className={filter === k ? "active" : ""}
              onClick={() => F(k)}
            >
              {title}
            </button>
          ))}
        </div>
      </div>
      <div className="campus-courses">
        {shown.map((a) => (
          <article className="campus-course" key={a.id}>
            <div className="course-cover">
              <BookOpen size={40} />
              <span>{a.completed ? "Completed" : "Learning path"}</span>
            </div>
            <div className="course-details">
              <small>Information security · Version {a.revision}</small>
              <h2>{a.title}</h2>
              <p>
                {a.modules} modules · {a.lessons} lessons · Final examination
              </p>
              <p>
                <CalendarDays size={15} /> Due {date(a.due)}
              </p>
              <div className="row between">
                <span>
                  {a.finished_lessons}/{a.lessons} lessons
                </span>
                <strong>{progress(a)}%</strong>
              </div>
              <progress
                aria-label={a.title + " progress"}
                max={100}
                value={progress(a)}
              />
              <a className="primary" href={"#learn/" + a.id}>
                {a.completed ? <CheckCircle2 size={17} /> : <Play size={17} />}{" "}
                {a.completed
                  ? "Review course"
                  : a.started
                    ? "Continue learning"
                    : "Start course"}
              </a>
            </div>
          </article>
        ))}
      </div>
      {!shown.length && <Empty>No courses in this view.</Empty>}
      <section className="campus-achievements">
        <div className="section-head">
          <h2>
            <Medal size={22} /> My achievements
          </h2>
        </div>
        {h.certificates.length ? (
          <div className="achievement-grid">
            {h.certificates.map((c) => (
              <article className="achievement" key={c.id}>
                <Medal size={42} />
                <div>
                  <h3>{c.title}</h3>
                  <p>
                    {c.holder} · {date(c.issued)}
                  </p>
                  <small>
                    Version {c.revision} · Final score {c.score}%
                  </small>
                  <a
                    className="button"
                    href={"/api/certificates/" + c.id + "/pdf"}
                  >
                    Download certificate
                  </a>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty>
            Complete a course and pass its final examination to earn your first
            badge and certificate.
          </Empty>
        )}
      </section>
    </>
  );
}
