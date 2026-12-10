import { test } from "node:test";
import assert from "node:assert/strict";
import { embedded } from "../src/local-store.ts";
import { migrate } from "../src/migrate.ts";
import { periods, trendData } from "../src/trend-data.ts";
import { workbook, trends } from "../src/trends.ts";
import { unzipSync, strFromU8 } from "fflate";
import Fastify from "fastify";
import { Problem } from "../src/rules.ts";
import type { Person } from "../src/auth.ts";
test("report calendar respects Manila midnight and truncated custom periods", () => {
  const result = periods(
    { from: "2026-01-15", to: "2026-03-31", interval: "month" },
    new Date("2026-02-28T16:00:00.000Z"),
  );
  assert.deepEqual(
    result.map((v) => v.label),
    ["2026-01", "2026-02", "2026-03"],
  );
  assert.equal(result[0].from, "2026-01-14T16:00:00.000Z");
  assert.equal(result[1].until, "2026-02-28T16:00:00.000Z");
  assert.equal(result[2].partial, true);
});
test("XLSX creates literal string cells and numeric measurements", () => {
  const parts = unzipSync(workbook([["=1+1", 82.5, "A&B"]]));
  const sheet = strFromU8(parts["xl/worksheets/sheet1.xml"]);
  assert.match(sheet, /inlineStr/);
  assert.match(sheet, /<v>82.5<\/v>/);
  assert.match(sheet, /A&amp;B/);
  assert.doesNotMatch(sheet, /<f>/);
});
test("month-end evidence preserves deactivations, transfers and superseded assignments; exports are restricted and audited", async () => {
  const db = await embedded(),
    app = Fastify();
  try {
    await migrate(db);
    const [p] = await db.rows(
      "INSERT INTO programs(name,kind) VALUES('ISMS','course') RETURNING id",
    );
    const [v] = await db.rows(
      "INSERT INTO versions(program,revision,title,pass,validity) VALUES($1,1,'Basics',80,365) RETURNING id",
      [p.id],
    );
    const [d] = await db.rows(
        "INSERT INTO departments(name) VALUES('Service') RETURNING id",
      ),
      [d2] = await db.rows(
        "INSERT INTO departments(name) VALUES('Operations') RETURNING id",
      );
    const [a] = await db.rows(
        "INSERT INTO people(name,oid,department) VALUES('A',gen_random_uuid(),$1) RETURNING id",
        [d.id],
      ),
      [b] = await db.rows(
        "INSERT INTO people(name,oid,department) VALUES('B',gen_random_uuid(),$1) RETURNING id",
        [d.id],
      );
    for (const person of [a.id, b.id])
      await db.rows(
        "INSERT INTO enrollments(person,version,assigned,opens,due,completed) VALUES($1,$2,'2026-01-01','2026-01-01','2026-01-30',CASE WHEN $3::boolean THEN timestamptz '2026-01-17' ELSE NULL END)",
        [person, v.id, person === a.id],
      );
    // Label fixture events with deterministic historical timestamps; application writes use the database clock.
    await db.rows("UPDATE trend_baseline SET since='2026-01-01'");
    await db.rows("UPDATE trend_roster SET at='2026-01-01'");
    await db.rows("UPDATE trend_assignments SET at='2026-01-01'");
    await db.rows("UPDATE people SET active=false WHERE id=$1", [b.id]);
    await db.rows("UPDATE people SET department=$2 WHERE id=$1", [a.id, d2.id]);
    await db.rows(
      "UPDATE trend_roster SET at='2026-02-01' WHERE NOT active OR department=$1",
      [d2.id],
    );
    await db.rows(
      "INSERT INTO enrollments(person,version,assigned,opens,due) VALUES($1,$2,'2026-03-01','2026-03-01','2026-03-20')",
      [a.id, v.id],
    );
    await db.rows(
      "UPDATE trend_assignments SET at='2026-03-01' WHERE opens='2026-03-01'",
    );
    const now = new Date("2026-05-01T00:00:00Z"),
      filter = {
        interval: "month" as const,
        from: "2025-12-01",
        to: "2026-03-31",
      };
    const data = await trendData(db, filter, now);
    assert.deepEqual(
      data.points.map((p) => [p.total, p.completed, p.rate, p.change]),
      [
        [0, 0, null, null],
        [2, 1, 50, null],
        [1, 1, 100, 50],
        [1, 0, 0, -100],
      ],
    );
    assert.equal(data.points[0].available, false);
    assert.equal(data.points[1].ontime, 1);
    assert.equal(data.points[3].states.Overdue, 1);
    assert.deepEqual(
      (await trendData(db, { ...filter, department: d.id }, now)).points.map(
        (p) => p.total,
      ),
      [0, 2, 0, 0],
    );
    const [assessment] = await db.rows(
      "INSERT INTO programs(name,kind) VALUES('Knowledge check','assessment') RETURNING id",
    );
    const [version] = await db.rows(
      "INSERT INTO versions(program,revision,title,pass) VALUES($1,1,'Check',80) RETURNING id",
      [assessment.id],
    );
    const [exam] = await db.rows(
      "INSERT INTO enrollments(person,version,assigned,opens,due) VALUES($1,$2,'2026-02-01','2026-02-01','2026-02-28') RETURNING id",
      [a.id, version.id],
    );
    for (const [date, correct] of [
      ["2026-02-11", true],
      ["2026-02-12", false],
    ] as const) {
      await db.rows(
        "INSERT INTO attempts(enrollment,scope,items,started,submitted,answers,score,passed) VALUES($1,'final',$2::jsonb,$3,$3,$4::jsonb,$5,$6)",
        [
          exam.id,
          JSON.stringify([
            { id: "q", correct: "yes", domain: "Data protection" },
          ]),
          date,
          JSON.stringify({ q: correct ? "yes" : "no" }),
          correct ? 100 : 0,
          correct,
        ],
      );
    }
    const scored = await trendData(
      db,
      { ...filter, assessment: version.id, domain: "Data protection" },
      now,
    );
    assert.equal(scored.points[2].assessment, 50);
    assert.deepEqual(scored.points[2].domains, [
      { domain: "Data protection", responses: 2, correct: 1 },
    ]);
    const annual = await trendData(db, { ...filter, interval: "year" }, now);
    assert.equal(annual.points.at(-1)?.total, 1);
    assert.equal(annual.points.at(-1)?.assessment, 50);
    const actor = {
      id: a.id,
      name: "Evidence reviewer",
      department: null,
      roles: ["auditor"],
      created_at: new Date(),
    } as Person;
    app.decorateRequest("person", null);
    app.addHook("onRequest", async (req) => {
      req.person = {
        ...actor,
        roles: req.headers["x-test-role"] === "auditor" ? actor.roles : [],
      };
    });
    app.setErrorHandler((e, _req, rep) =>
      rep
        .code(e instanceof Problem ? e.status : 500)
        .send({ error: "Request denied" }),
    );
    trends(app, {
      db,
      origin: "http://localhost",
      media: "",
      hosts: [],
      production: false,
      local: true,
    });
    for (const ext of ["csv", "pdf", "xlsx"]) {
      const url = "/api/admin/trends." + ext + "?from=2026-01-01&to=2026-03-31";
      assert.equal((await app.inject({ url })).statusCode, 403);
      const res = await app.inject({
        url,
        headers: { "x-test-role": "auditor" },
      });
      assert.equal(res.statusCode, 200);
      if (ext === "csv")
        assert.match(res.body, /"2026-01","Recorded","1","2","50"/);
      if (ext === "xlsx")
        assert.ok(unzipSync(res.rawPayload)["xl/workbook.xml"]);
      if (ext === "pdf")
        assert.equal(res.rawPayload.subarray(0, 4).toString(), "%PDF");
    }
    assert.equal(
      (await db.rows("SELECT id FROM audit WHERE action LIKE 'trend.export.%'"))
        .length,
      3,
    );
  } finally {
    await app.close();
    await db.close();
  }
});
