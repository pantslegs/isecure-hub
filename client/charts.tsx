import { useState } from "react";
export interface Metrics {
  status: Record<string, number>;
  assignedEmployees: number;
  startedEmployees: number;
  expiredEmployees: number;
  avgFinal: number | null;
  assessmentPass: number | null;
  monthly: [string, number][];
  annual: [string, number][];
  departments: { label: string; done: number; total: number }[];
  domains: { label: string; responses: number; mean: string }[];
  lessons: number;
  quizzes: number;
  modulePasses: number;
}
function Bars({
  title,
  rows,
  max,
}: {
  title: string;
  rows: [string, number, string][];
  max: number;
}) {
  return (
    <section className="card text-card">
      <h3>{title}</h3>
      {rows.length ? (
        rows.map(([k, v, l]) => (
          <div key={k} className="metric">
            <div className="row between">
              <span>{k}</span>
              <strong>{l}</strong>
            </div>
            <progress aria-label={k} value={v} max={max || 1} />
          </div>
        ))
      ) : (
        <p>No matching records yet.</p>
      )}
    </section>
  );
}
export function Charts({ m }: { m: Metrics }) {
  const [period, P] = useState("monthly"),
    [domain, D] = useState("");
  const values = period === "monthly" ? m.monthly : m.annual;
  return (
    <details className="card text-card analytics">
      <summary>Training and assessment analytics</summary>
      <div className="chart-grid">
        <Bars
          title="Employees by training status"
          rows={Object.entries(m.status).map(([k, v]) => [k, v, String(v)])}
          max={m.assignedEmployees}
        />
        <Bars
          title="Completion by department"
          rows={m.departments.map((v) => [
            v.label,
            Math.round((100 * v.done) / v.total),
            v.done + " / " + v.total,
          ])}
          max={100}
        />
        <div>
          <label>
            Trend period
            <select value={period} onChange={(e) => P(e.target.value)}>
              <option value="monthly">Monthly</option>
              <option value="annual">Yearly</option>
            </select>
          </label>
          <Bars
            title="Course completions"
            rows={values.map(([k, v]) => [k, v, String(v)])}
            max={Math.max(1, ...values.map((v) => v[1]))}
          />
        </div>
        <div>
          <label>
            Knowledge domain
            <select value={domain} onChange={(e) => D(e.target.value)}>
              <option value="">All domains</option>
              {m.domains.map((v) => (
                <option key={v.label}>{v.label}</option>
              ))}
            </select>
          </label>
          <Bars
            title="Correct responses by domain"
            rows={m.domains
              .filter((d) => !domain || domain === d.label)
              .map((v) => [
                v.label,
                Number(v.mean),
                v.mean + "% (" + v.responses + ")",
              ])}
            max={100}
          />
        </div>
      </div>
      <p>
        {m.startedEmployees} employees started training · {m.expiredEmployees}{" "}
        with expired completions · {m.lessons} completed lessons ·{" "}
        {m.modulePasses} passed modules · {m.quizzes} submitted attempts
      </p>
      <p>
        Average passing final score{" "}
        {m.avgFinal === null ? "—" : m.avgFinal + "%"} · Standalone assignments
        passed among attempted{" "}
        {m.assessmentPass === null ? "—" : m.assessmentPass + "%"}
      </p>
      <small>
        Employee status uses the most urgent outstanding course. Month and year
        follow completion time in Asia/Manila. Domain percentages include all
        submitted responses in the filtered cohort.
      </small>
    </details>
  );
}
