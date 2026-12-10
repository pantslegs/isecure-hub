import { useEffect, useId, useState } from "react";
import { Activity, Download, Settings2, TrendingUp } from "lucide-react";
import { api } from "./types";
import { Modal } from "./ui";
import type { trendData } from "../src/trend-data";
import "./trends.css";
type Data = Awaited<ReturnType<typeof trendData>>;
type Point = Data["points"][number];
type Options = {
  manageTarget: boolean;
  departments: { id: string; name: string }[];
  versions: {
    id: string;
    title: string;
    revision: number;
    program: string;
    kind: string;
    name: string;
  }[];
  domains: { domain: string }[];
};
function dates(span: string) {
  const now = new Date(Date.now() + 8 * 3600000);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  if (span === "year") {
    d.setUTCMonth(0);
    d.setUTCFullYear(d.getUTCFullYear() - 1);
  } else d.setUTCMonth(d.getUTCMonth() - Number(span) + 1);
  return {
    from: d.toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
    interval: span === "year" ? "year" : "month",
  };
}
const stateNames = ["Completed", "In progress", "Not started", "Overdue"];
function format(label: string) {
  return label.length === 4
    ? label
    : new Intl.DateTimeFormat("en", {
        timeZone: "UTC",
        month: "short",
        year: "numeric",
      }).format(new Date(label + "-01T00:00:00Z"));
}
function Plot({
  data,
  index,
  setIndex,
}: {
  data: Data;
  index: number;
  setIndex: (i: number) => void;
}) {
  const { points, target } = data;
  const n = points.length;
  const x = (i: number) => 48 + (n > 1 ? i / (n - 1) : 0.5) * 652,
    y = (v: number) => 160 - 1.36 * v;
  let previous = false;
  const path = points
    .map((p, i) => {
      if (p.rate === null) {
        previous = false;
        return "";
      }
      const cmd = previous ? "L" : "M";
      previous = true;
      return cmd + x(i) + " " + y(p.rate);
    })
    .join(" ");
  const p = points[index];
  const desc = p
    ? p.available
      ? p.total
        ? p.completed +
          " of " +
          p.total +
          " eligible employees compliant · " +
          p.rate +
          "%"
        : "No eligible assigned employees"
      : "Historical coverage unavailable"
    : "No reporting period";
  return (
    <div className="trend-plot">
      <div className="trend-legend">
        <span>
          <i />
          Completion rate
        </span>
        {target !== null && (
          <span>
            <i className="target-swatch" />
            Target {target}%
          </span>
        )}
      </div>
      <svg
        viewBox="0 0 730 190"
        role="group"
        aria-label="ISMS completion rates on a zero to one hundred percent scale"
      >
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line
              className="chart-gridline"
              x1="48"
              x2="700"
              y1={y(v)}
              y2={y(v)}
            />
            <text x="35" y={y(v) + 4} textAnchor="end">
              {v}%
            </text>
          </g>
        ))}
        {target !== null && (
          <line
            className="chart-target"
            x1="48"
            x2="700"
            y1={y(target)}
            y2={y(target)}
          />
        )}
        <path className="chart-line" d={path} />
        {points.map((p, i) => (
          <g key={p.label}>
            {p.rate !== null && (
              <circle
                className={index === i ? "chart-dot current" : "chart-dot"}
                cx={x(i)}
                cy={y(p.rate)}
                r={index === i ? 6 : 4}
                tabIndex={0}
                role="button"
                aria-label={
                  p.label +
                  " " +
                  p.rate +
                  " percent, " +
                  p.completed +
                  " of " +
                  p.total +
                  ", change " +
                  (p.change ?? "unavailable") +
                  " percentage points"
                }
                onFocus={() => setIndex(i)}
                onMouseEnter={() => setIndex(i)}
                onClick={() => setIndex(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setIndex(i);
                  }
                }}
              >
                <title>
                  {format(p.label)} · {p.rate}% · {p.completed}/{p.total} ·
                  Change {p.change ?? "—"} pp
                </title>
              </circle>
            )}
            {(i === n - 1 ||
              (i % Math.ceil(n / 6) === 0 &&
                i < n - 1 - Math.floor(n / 12))) && (
              <text x={x(i)} y="183" textAnchor="middle">
                {format(p.label)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="trend-inspect">
        <label>
          Inspect period
          <select
            value={p?.label ?? ""}
            onChange={(e) =>
              setIndex(points.findIndex((p) => p.label === e.target.value))
            }
          >
            {points.map((p) => (
              <option key={p.label} value={p.label}>
                {format(p.label)}
                {p.partial ? " · partial" : ""}
              </option>
            ))}
          </select>
        </label>
        <p aria-live="polite">
          {desc}
          {p?.change != null && (
            <small>
              {p.change === 0
                ? "No change"
                : Math.abs(p.change) +
                  " percentage points " +
                  (p.change > 0 ? "higher" : "lower")}{" "}
              than the preceding period.
            </small>
          )}
        </p>
      </div>
    </div>
  );
}
function Measure({
  name,
  points,
  values,
  percentage,
}: {
  name: string;
  points: Point[];
  values: (number | null)[];
  percentage?: boolean;
}) {
  const max = percentage ? 100 : Math.max(1, ...values.map((v) => v ?? 0));
  const x = (i: number) =>
      12 + (points.length > 1 ? i / (points.length - 1) : 0.5) * 276,
    y = (v: number) => 52 - (44 * v) / max;
  let previous = false;
  const path = values
    .map((v, i) => {
      if (v === null) {
        previous = false;
        return "";
      }
      const segment = (previous ? "L" : "M") + x(i) + " " + y(v);
      previous = true;
      return segment;
    })
    .join(" ");
  return (
    <figure className="trend-measure">
      <figcaption>{name}</figcaption>
      <svg
        viewBox="0 0 300 60"
        role="img"
        aria-label={
          name + " by reporting period. Values are listed in the table."
        }
      >
        <line className="chart-gridline" x1="10" x2="289" y1="52" y2="52" />
        <path className="chart-line" d={path} />
        {values.map((v, i) =>
          v === null ? null : (
            <circle
              key={points[i].label}
              className="chart-dot"
              cx={x(i)}
              cy={y(v)}
              r="3"
            >
              <title>
                {format(points[i].label)}: {v}
                {percentage ? "%" : ""}
              </title>
            </circle>
          ),
        )}
      </svg>
      <small>
        {points[0] ? format(points[0].label) : "—"} –{" "}
        {points.at(-1) ? format(points.at(-1)!.label) : "—"}
      </small>
    </figure>
  );
}
function Breakdown({ points, idx }: { points: Point[]; idx: number }) {
  const p = points[idx];
  if (!p) return null;
  return (
    <div className="trend-details">
      <section>
        <h3>Training status over time</h3>
        <p>Employees by their highest-priority outstanding course.</p>
        <div className="status-key">
          {stateNames.map((s, i) => (
            <span key={s}>
              <b className={"state-" + i} />
              {s}
            </span>
          ))}
        </div>
        <div className="trend-scroll">
          {points
            .filter((p) => p.available)
            .map((p) => (
              <div key={p.label} className="stack-row">
                <span>{format(p.label)}</span>
                <svg
                  viewBox="0 0 100 7"
                  preserveAspectRatio="none"
                  aria-label={stateNames
                    .map((s) => s + " " + p.states[s])
                    .join(", ")}
                  role="img"
                >
                  {stateNames.map((s, i) => (
                    <rect
                      key={s}
                      x={
                        (stateNames
                          .slice(0, i)
                          .reduce((n, v) => n + p.states[v], 0) *
                          100) /
                        (p.total || 1)
                      }
                      width={(100 * p.states[s]) / (p.total || 1)}
                      y="0"
                      height="7"
                      className={"state-" + i}
                    >
                      <title>
                        {s}: {p.states[s]}
                      </title>
                    </rect>
                  ))}
                </svg>
              </div>
            ))}
        </div>
      </section>
      <section>
        <h3>Department compliance</h3>
        <p>{format(p.label)} · Employees meeting their requirements</p>
        {p.departments.length ? (
          p.departments.map((d) => (
            <div className="dept-meter" key={d.department}>
              <span>{d.department}</span>
              <strong>
                {d.completed} / {d.total}
              </strong>
              <progress
                max={d.total || 1}
                value={d.completed}
                aria-label={d.department + " completion"}
              />
            </div>
          ))
        ) : (
          <p>No eligible employees in this period.</p>
        )}
      </section>
      <section>
        <h3>Achievements and assessment performance</h3>
        <Measure
          name="New training completions"
          points={points}
          values={points.map((p) => (p.available ? p.achievements : null))}
        />
        <Measure
          name="On-time share of completed assignments"
          points={points}
          values={points.map((p) =>
            p.achievements
              ? Math.round((100 * p.ontime) / p.achievements)
              : null,
          )}
          percentage
        />
        <Measure
          name="Mean assessment score"
          points={points}
          values={points.map((p) => p.assessment)}
          percentage
        />
        <div className="trend-scroll">
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th>New completions</th>
                <th>On time</th>
                <th>Mean score</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.label}>
                  <td>{format(p.label)}</td>
                  <td>{p.available ? p.achievements : "—"}</td>
                  <td>{p.available ? p.ontime : "—"}</td>
                  <td>{p.assessment === null ? "—" : p.assessment + "%"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h3>Knowledge domain accuracy</h3>
        <p>{format(p.label)} · Correct responses among submitted answers</p>
        {p.domains.length ? (
          p.domains.map((d) => (
            <div className="dept-meter" key={d.domain}>
              <span>{d.domain}</span>
              <strong>{Math.round((d.correct * 100) / d.responses)}%</strong>
              <progress
                aria-label={d.domain}
                value={d.correct}
                max={d.responses}
              />
              <small>
                {d.correct} of {d.responses} responses
              </small>
            </div>
          ))
        ) : (
          <p>No scored responses for this selection.</p>
        )}
      </section>
    </div>
  );
}
export function Trends({ compact = false }: { compact?: boolean }) {
  const key = useId(),
    [query, Q] = useState(""),
    [opts, O] = useState<Options | null>(null),
    [r, R] = useState<Data | null>(null),
    [err, E] = useState(""),
    [index, I] = useState(0),
    [span, S] = useState("6"),
    [period, P] = useState(dates("6")),
    [target, T] = useState(false),
    [reload, B] = useState(0);
  useEffect(() => {
    api<Options>("/api/admin/trend-options")
      .then(O)
      .catch((e) => E(e.message));
  }, []);
  useEffect(() => {
    let active = true;
    R(null);
    E("");
    api<Data>("/api/admin/trends?" + query)
      .then((d) => {
        if (active) {
          R(d);
          I(Math.max(d.points.length - 1, 0));
        }
      })
      .catch((e) => {
        if (active) E(e.message);
      });
    return () => {
      active = false;
    };
  }, [query, reload]);
  const versions = opts?.versions ?? [],
    programs = versions.filter(
      (v, i, a) =>
        v.kind === "course" &&
        a.findIndex((x) => x.program === v.program) === i,
    ),
    last = r?.points.at(-1);
  return (
    <section
      className={"trends " + (compact ? "trend-compact" : "")}
      aria-labelledby={key}
    >
      <div className="trend-title">
        <div>
          <p className="trend-kicker">
            <Activity size={15} />
            Compliance analytics
          </p>
          <h2 id={key}>Overall ISMS Training Completion Trend</h2>
        </div>
        {compact ? (
          <a className="button" href="#analytics">
            Explore analytics
          </a>
        ) : (
          opts?.manageTarget && (
            <button onClick={() => T(true)}>
              <Settings2 size={16} />
              Set target
            </button>
          )
        )}
      </div>
      {!compact && (
        <form
          className="trend-filters"
          onSubmit={(e) => {
            e.preventDefault();
            const q = new URLSearchParams();
            new FormData(e.currentTarget).forEach((v, k) => {
              if (v) q.set(k, String(v));
            });
            Q(q.toString());
          }}
        >
          <label>
            Reporting period
            <select
              value={span}
              onChange={(e) => {
                S(e.target.value);
                if (e.target.value !== "custom") P(dates(e.target.value));
              }}
            >
              {[
                ["2", "Current vs previous month"],
                ["6", "Last six months"],
                ["12", "Last twelve months"],
                ["year", "Current vs previous year"],
                ["custom", "Custom dates"],
              ].map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Group by
            <select
              name="interval"
              value={period.interval}
              onChange={(e) => P({ ...period, interval: e.target.value })}
            >
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </label>
          {(["from", "to"] as const).map((k) => (
            <label key={k}>
              {k === "from" ? "From" : "Through"}
              <input
                name={k}
                type="date"
                value={period[k]}
                required
                onChange={(e) => {
                  S("custom");
                  P({ ...period, [k]: e.target.value });
                }}
              />
            </label>
          ))}
          <label>
            Department
            <select name="department">
              <option value="">All departments</option>
              {opts?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Course
            <select name="program">
              <option value="">All courses</option>
              {programs.map((d) => (
                <option key={d.program} value={d.program}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Training version
            <select name="version">
              <option value="">All versions</option>
              {versions
                .filter((v) => v.kind === "course")
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} · v{v.revision}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Assessment
            <select name="assessment">
              <option value="">All assessments</option>
              {versions
                .filter((v) => v.kind === "assessment")
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} · v{v.revision}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Knowledge domain
            <select name="domain">
              <option value="">All domains</option>
              {opts?.domains.map((v) => (
                <option key={v.domain}>{v.domain}</option>
              ))}
            </select>
          </label>
          <label>
            Training status
            <select name="status">
              <option value="">All statuses</option>
              {stateNames.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button className="primary">Apply filters</button>
        </form>
      )}
      {err && <p role="alert">{err}</p>}
      {!r && !err && <p role="status">Loading reporting periods…</p>}
      {r && (
        <>
          <div className="trend-summary">
            <strong>{last?.rate == null ? "—" : last.rate + "%"}</strong>
            <div>
              {last ? format(last.label) : "Empty period"}
              <small>
                {last?.total
                  ? last.completed +
                    " of " +
                    last.total +
                    " eligible employees compliant"
                  : "No eligible assignments in this period"}
              </small>
            </div>
          </div>
          <Plot data={r} index={index} setIndex={I} />
          <small>
            Historical coverage begins{" "}
            {new Date(r.baseline).toLocaleDateString("en-GB", {
              timeZone: "Asia/Manila",
            })}
            . Open periods use the latest recorded state.
          </small>
          {!compact && (
            <>
              <Breakdown points={r.points} idx={index} />
              <details className="trend-definition">
                <summary>Metric definitions</summary>
                <p>{r.definition}</p>
                <p>
                  Course, version and training status select compliance records.
                  Assessment and knowledge domain select assessment evidence.
                  Date and department apply to both.
                </p>
              </details>
              <div className="trend-exports">
                <Download size={16} />
                Export filtered evidence{" "}
                {["csv", "xlsx", "pdf"].map((ext) => (
                  <a
                    className="button"
                    key={ext}
                    href={"/api/admin/trends." + ext + "?" + query}
                  >
                    {ext.toUpperCase()}
                  </a>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {target && (
        <Modal title="Compliance target" close={() => T(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await api("/api/admin/trends/target", {
                  target: Number(f.get("target")),
                });
                T(false);
                B((v) => v + 1);
              } catch (e) {
                E((e as Error).message);
                T(false);
              }
            }}
          >
            <label>
              Target completion (%)
              <input
                name="target"
                type="number"
                step=".1"
                min="0"
                max="100"
                defaultValue={r?.target ?? ""}
                required
              />
            </label>
            <button className="primary">Save target</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
