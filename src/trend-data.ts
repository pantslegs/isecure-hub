import { z } from "zod";
import type { Db } from "./db.ts";
export const trendFilters = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    interval: z.enum(["month", "year"]).default("month"),
    department: z.uuid().optional(),
    program: z.uuid().optional(),
    version: z.uuid().optional(),
    assessment: z.uuid().optional(),
    domain: z.string().trim().min(1).max(180).optional(),
    status: z
      .enum(["Completed", "In progress", "Overdue", "Not started"])
      .optional(),
  })
  .strict()
  .refine(
    (f) => !f.from || !f.to || f.from <= f.to,
    "End date must follow start date.",
  );
export type Filter = z.infer<typeof trendFilters>;
export const definition =
  "At period end in Asia/Manila, an eligible active employee is compliant when their latest open assignment for every selected course is complete and unexpired. A new open assignment supersedes the preceding assignment for its program. Course percentages count people once. Achievements count newly completed assignments. On-time measures completed assignments on or before due. Assessment means use all submitted standalone attempts. Domain accuracy uses scored item responses.";
const day = 86400000;
export function periods(f: Filter, now: Date) {
  const today = new Date(now.getTime() + 8 * 3600000)
    .toISOString()
    .slice(0, 10);
  const end = f.to && f.to < today ? f.to : today;
  const start = new Date(end + "T00:00:00Z");
  start.setUTCDate(1);
  if (f.interval === "year") {
    start.setUTCMonth(0);
    start.setUTCFullYear(start.getUTCFullYear() - 2);
  } else start.setUTCMonth(start.getUTCMonth() - 5);
  const from = f.from ?? start.toISOString().slice(0, 10);
  const rows: {
    label: string;
    from: string;
    until: string;
    partial: boolean;
  }[] = [];
  const cursor = new Date(from + "T00:00:00Z");
  cursor.setUTCDate(1);
  if (f.interval === "year") cursor.setUTCMonth(0);
  while (cursor.toISOString().slice(0, 10) <= end && from <= end) {
    if (rows.length >= 120)
      throw RangeError("Choose a reporting window of 120 periods or fewer.");
    const label = cursor.toISOString().slice(0, f.interval === "year" ? 4 : 7);
    const begin =
      Math.max(cursor.getTime(), Date.parse(from + "T00:00:00Z")) - 8 * 3600000;
    cursor.setUTCMonth(cursor.getUTCMonth() + (f.interval === "year" ? 12 : 1));
    const cutoff = Math.min(
      cursor.getTime() - 8 * 3600000,
      Date.parse(end + "T00:00:00Z") + day - 8 * 3600000,
      now.getTime() + 1,
    );
    rows.push({
      label,
      from: new Date(begin).toISOString(),
      until: new Date(cutoff).toISOString(),
      partial:
        cutoff < cursor.getTime() - 8 * 3600000 ||
        new Date(begin + 8 * 3600000).toISOString().slice(0, 10) !==
          (f.interval === "year" ? label + "-01-01" : label + "-01"),
    });
  }
  return rows;
}
const ctes = `WITH periods AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS t(label text,"from" timestamptz,until timestamptz)),
roster AS (SELECT DISTINCT ON(t.label,r.person) t.label,r.person,r.active,r.department FROM periods t JOIN trend_roster r ON r.at<t.until ORDER BY t.label,r.person,r.at DESC,r.seq DESC),
history AS (SELECT DISTINCT ON(t.label,a.enrollment) t.label,t."from",t.until,a.* FROM periods t JOIN trend_assignments a ON a.at<t.until ORDER BY t.label,a.enrollment,a.at DESC,a.seq DESC),
courses AS (SELECT h.*,r.department,v.program,v.validity FROM history h JOIN roster r ON r.label=h.label AND r.person=h.person JOIN versions v ON v.id=h.version JOIN programs p ON p.id=v.program WHERE p.kind='course' AND r.active AND h.assigned<h.until AND h.opens<h.until AND ($2::uuid IS NULL OR r.department=$2) AND ($3::uuid IS NULL OR v.program=$3)),
latest AS (SELECT DISTINCT ON(label,person,program) * FROM courses ORDER BY label,person,program,opens DESC,assigned DESC,enrollment DESC),
individual AS (SELECT label,person,department,max(CASE WHEN completed<until AND (validity IS NULL OR completed+make_interval(days=>validity)>=until) THEN 0 WHEN due<until THEN 3 WHEN started<until THEN 2 ELSE 1 END) priority FROM latest WHERE ($4::uuid IS NULL OR version=$4) GROUP BY label,person,department),
population AS (SELECT *, (ARRAY['Completed','Not started','In progress','Overdue'])[priority+1] AS state FROM individual)`;
export async function trendData(db: Db, f: Filter, now = new Date()) {
  const buckets = periods(f, now);
  const args = [
    JSON.stringify(buckets),
    f.department ?? null,
    f.program ?? null,
    f.version ?? null,
    f.status ?? null,
  ];
  const populations = await db.rows(
    ctes +
      ` SELECT p.label,p.state,coalesce(d.name,'Unassigned') department,count(*)::int n FROM population p LEFT JOIN departments d ON d.id=p.department WHERE ($5::text IS NULL OR p.state=$5) GROUP BY 1,2,3 ORDER BY 1,3,2`,
    args,
  );
  const counts = await db.rows(
    ctes +
      ` SELECT c.label,count(*)::int achievements,count(*) FILTER(WHERE c.completed<=c.due)::int ontime FROM courses c JOIN population p ON p.person=c.person AND p.label=c.label WHERE c.completed>=c."from" AND c.completed<c.until AND ($4::uuid IS NULL OR c.version=$4) AND ($5::text IS NULL OR p.state=$5) GROUP BY c.label`,
    args,
  );
  const assessmentRows = await db.rows(
    `WITH periods AS (SELECT * FROM jsonb_to_recordset($1::jsonb) AS t(label text,"from" timestamptz,until timestamptz)),
 submissions AS (SELECT t.label,a.id,a.items,a.answers,a.score,p.kind FROM periods t JOIN attempts a ON a.submitted>=t."from" AND a.submitted<t.until JOIN enrollments e ON e.id=a.enrollment JOIN versions v ON v.id=e.version JOIN programs p ON p.id=v.program JOIN LATERAL(SELECT active,department FROM trend_roster WHERE person=e.person AND at<=a.submitted ORDER BY at DESC,seq DESC LIMIT 1) r ON r.active WHERE ($2::uuid IS NULL OR r.department=$2) AND ((p.kind='assessment' AND ($3::uuid IS NULL OR v.id=$3)) OR (p.kind='course' AND $3::uuid IS NULL AND ($5::uuid IS NULL OR v.program=$5) AND ($6::uuid IS NULL OR v.id=$6)))),
 items AS (SELECT label,id,score,kind,q->>'domain' domain,CASE WHEN answers->>(q->>'id')=q->>'correct' THEN 1 ELSE 0 END correct FROM submissions CROSS JOIN LATERAL jsonb_array_elements(items) q WHERE ($4::text IS NULL OR q->>'domain'=$4)),
 attempts_by_period AS (SELECT DISTINCT label,id,score FROM items WHERE kind='assessment') SELECT label,domain,count(*)::int responses,sum(correct)::int correct,(SELECT round(avg(a.score),1) FROM attempts_by_period a WHERE a.label=i.label) mean FROM items i GROUP BY label,domain ORDER BY label,domain`,
    [
      args[0],
      args[1],
      f.assessment ?? null,
      f.domain ?? null,
      f.program ?? null,
      f.version ?? null,
    ],
  );
  const [base] = await db.rows("SELECT since FROM trend_baseline");
  const [target] = await db.rows(
    "SELECT value FROM settings WHERE key='compliance_target'",
  );
  let prev: number | null = null;
  const points = buckets.map((b) => {
    const available = Date.parse(b.until) > new Date(base.since).getTime(),
      members = populations.filter((r) => r.label === b.label),
      total = members.reduce((s, r) => s + r.n, 0),
      completed = members
        .filter((r) => r.state === "Completed")
        .reduce((s, r) => s + r.n, 0),
      rate =
        available && total ? Math.round((1000 * completed) / total) / 10 : null,
      change =
        rate !== null && prev !== null
          ? Math.round((rate - prev) * 10) / 10
          : null;
    prev = b.partial ? null : rate;
    const n = counts.find((r) => r.label === b.label),
      assess = assessmentRows.filter((r) => r.label === b.label);
    return {
      ...b,
      available,
      total,
      completed,
      rate,
      change,
      achievements: n?.achievements ?? 0,
      ontime: n?.ontime ?? 0,
      assessment: assess[0]?.mean != null ? Number(assess[0].mean) : null,
      states: Object.fromEntries(
        ["Completed", "In progress", "Not started", "Overdue"].map((s) => [
          s,
          members.filter((r) => r.state === s).reduce((sum, r) => sum + r.n, 0),
        ]),
      ),
      departments: [...new Set(members.map((r) => String(r.department)))].map(
        (department) => {
          const g = members.filter((r) => r.department === department);
          return {
            department,
            total: g.reduce((s, r) => s + r.n, 0),
            completed: g
              .filter((r) => r.state === "Completed")
              .reduce((s, r) => s + r.n, 0),
          };
        },
      ),
      domains: assess.map((r) => ({
        domain: String(r.domain),
        responses: Number(r.responses),
        correct: Number(r.correct),
      })),
    };
  });
  return {
    points,
    baseline: new Date(base.since).toISOString(),
    generated: now.toISOString(),
    target: target ? Number(target.value) : null,
    definition,
    filters: f,
  };
}
