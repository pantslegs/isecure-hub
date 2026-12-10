import type { Db } from "./db.ts";
const monthFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  timeZone: "Asia/Manila",
});
function monthKey(value: string | Date) {
  const p = monthFormatter.formatToParts(new Date(value));
  return (
    p.find((x) => x.type === "year")!.value +
    "-" +
    p.find((x) => x.type === "month")!.value
  );
}
export function summaries(rows: Record<string, any>[]) {
  const courses = rows.filter((r) => r.kind === "course"),
    assessments = rows.filter((r) => r.kind === "assessment");
  const periods = new Map<string, number>(),
    years = new Map<string, number>(),
    groups = new Map<string, { done: number; total: number }>();
  const persons = new Map<string, Set<string>>();
  for (const r of courses) {
    const statuses = persons.get(r.person) ?? new Set();
    statuses.add(r.status);
    persons.set(r.person, statuses);
    const dept = groups.get(r.department) ?? { done: 0, total: 0 };
    dept.total++;
    if (r.completed) {
      dept.done++;
      const m = monthKey(r.completed),
        y = m.slice(0, 4);
      periods.set(m, (periods.get(m) ?? 0) + 1);
      years.set(y, (years.get(y) ?? 0) + 1);
    }
    groups.set(r.department, dept);
  }
  const status: Record<string, number> = {
    Completed: 0,
    "In progress": 0,
    "Not started": 0,
    Overdue: 0,
  };
  for (const s of persons.values())
    status[
      s.has("Overdue")
        ? "Overdue"
        : s.has("In progress")
          ? "In progress"
          : s.has("Not started")
            ? "Not started"
            : "Completed"
    ]++;
  const finals = courses.filter(
      (r) => r.passing_score !== null && r.passing_score !== undefined,
    ),
    attempted = assessments.filter((r) => r.first_score !== null);
  return {
    status,
    assignedEmployees: persons.size,
    startedEmployees: new Set(
      courses.filter((r) => r.started).map((r) => r.person),
    ).size,
    expiredEmployees: new Set(
      courses.filter((r) => r.expired).map((r) => r.person),
    ).size,
    avgFinal: finals.length
      ? Math.round(
          finals.reduce((s, v) => s + Number(v.passing_score), 0) /
            finals.length,
        )
      : null,
    assessmentPass: attempted.length
      ? Math.round(
          (100 * attempted.filter((v) => v.completed).length) /
            attempted.length,
        )
      : null,
    monthly: [...periods].sort(([a], [b]) => a.localeCompare(b)),
    annual: [...years].sort(([a], [b]) => a.localeCompare(b)),
    departments: [...groups].map(([label, v]) => ({
      label: label ?? "Unassigned",
      ...v,
    })),
  };
}
export async function engagement(db: Db, ids: string[]) {
  if (!ids.length)
    return { domains: [], lessons: 0, quizzes: 0, modulePasses: 0 };
  const domains = await db.rows(
    `SELECT q->>'domain' label,count(*)::int responses,
 round(100.0*avg(CASE WHEN a.answers->>(q->>'id')=q->>'correct' THEN 1 ELSE 0 END),1) mean
 FROM attempts a CROSS JOIN LATERAL jsonb_array_elements(a.items) q WHERE a.submitted IS NOT NULL AND a.enrollment=ANY($1::uuid[]) GROUP BY 1 ORDER BY 1`,
    [ids],
  );
  const [r] = await db.rows(
    `SELECT (SELECT count(*)::int FROM progress WHERE enrollment=ANY($1::uuid[]) AND completed) lessons,
 count(*)::int quizzes,count(*) FILTER(WHERE passed AND scope<>'final')::int AS "modulePasses" FROM attempts WHERE submitted IS NOT NULL AND enrollment=ANY($1::uuid[])`,
    [ids],
  );
  return {
    domains,
    lessons: r.lessons,
    quizzes: r.quizzes,
    modulePasses: r.modulePasses,
  };
}
