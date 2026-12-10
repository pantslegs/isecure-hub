import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { type FastifyInstance } from "fastify";
import { embedded } from "../src/local-store.ts";
import { postgres, type Store } from "../src/db.ts";
import { migrate } from "../src/migrate.ts";
import { seed, demoIds } from "../src/seed.ts";
import { appFor } from "../src/app.ts";
import { hash, type Context } from "../src/auth.ts";
import { tick } from "../src/worker.ts";
import { randomBytes, randomUUID } from "node:crypto";
import sharp from "sharp";
let db: Store,
  app: FastifyInstance,
  folder: string,
  eid: string,
  aid: string,
  foreign: string,
  policy: string;
const keys = new Map<string, string>(),
  origin = "http://127.0.0.1:3180";
before(async () => {
  process.env.NODE_ENV = "development";
  folder = await mkdtemp(join(tmpdir(), "isecure-test-"));
  db = process.env.TEST_DATABASE_URL
    ? postgres(process.env.TEST_DATABASE_URL)
    : await embedded(folder);
  await migrate(db);
  assert.equal(
    (await db.rows("SELECT id FROM people")).length,
    0,
    "Supply a fresh isolated test database",
  );
  await seed(db);
  const c: Context = {
    db,
    origin,
    media: resolve("sample"),
    production: false,
    local: true,
    hosts: ["docs.example.org"],
  };
  app = await appFor(c, false);
  for (const [role, id] of Object.entries(demoIds)) {
    const raw = randomBytes(32).toString("base64url");
    keys.set(role, raw);
    await db.rows(
      "INSERT INTO sessions(digest,person,expires) VALUES($1,$2,now()+interval '1 hour')",
      [hash(raw), id],
    );
  }
  const h = (await req("employee", "/api/home")).json();
  eid = h.enrollments.find((e: any) => e.kind === "course").id;
  aid = h.enrollments.find((e: any) => e.kind === "assessment").id;
  foreign = (await req("trainer", "/api/home")).json().enrollments[0].id;
  policy = h.docs.find((d: any) => d.kind === "policy").id;
});
after(async () => {
  await app?.close();
  await db?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});
function req(role: string, path: string, body?: object) {
  return app.inject({
    method: body ? "POST" : "GET",
    url: path,
    headers: { cookie: "isecure=" + (keys.get(role) ?? ""), origin },
    ...(body ? { payload: body } : {}),
  });
}
test("sessions, permissions, ownership, schemas and origin checks protect employee records", async () => {
  for (const path of ["/api/home", "/api/admin"])
    assert.equal((await req("nobody", path)).statusCode, 401);
  for (const path of [
    "/api/admin",
    "/api/admin/report",
    "/api/admin/report.csv",
  ])
    assert.equal((await req("employee", path)).statusCode, 403);
  assert.equal(
    (await req("employee", "/api/enroll/" + foreign)).statusCode,
    404,
  );
  assert.equal(
    (await req("employee", "/api/admin/versions", {})).statusCode,
    403,
  );
  assert.equal(
    (await req("employee", "/api/admin/lighthouse", {})).statusCode,
    403,
  );
  assert.equal(
    (await req("employee", "/api/content/" + policy + "/acknowledge", {}))
      .statusCode,
    200,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/api/content/" + policy + "/acknowledge",
        headers: { cookie: "isecure=" + keys.get("employee") },
        payload: {},
      })
    ).statusCode,
    403,
  );
  assert.equal((await req("employee", "/api/enroll/bad")).statusCode, 400);
});
test("policy acknowledgment is version-bound and idempotent, restricted policy stays private", async () => {
  await req("employee", "/api/content/" + policy + "/acknowledge", {});
  assert.equal(
    (
      await db.rows("SELECT person FROM acknowledgments WHERE publication=$1", [
        policy,
      ])
    ).length,
    1,
  );
  const [dept] = await db.rows(
    "INSERT INTO departments(name) VALUES('Security Operations') RETURNING id",
  );
  const [p] = await db.rows(
    `INSERT INTO publications(kind,title,summary,body,category,owner_name,classification,department,status,publish_at,needs_ack) VALUES ('policy','Limited','Example','Private','Reference','Owner','Restricted',$1,'Published',now(),true) RETURNING id`,
    [dept.id],
  );
  assert.equal((await req("employee", "/api/content/" + p.id)).statusCode, 404);
  assert.equal(
    (await req("employee", "/api/content/" + p.id + "/acknowledge", {}))
      .statusCode,
    404,
  );
});
test("two-person review, durable scheduled publication and duplicate delivery", async () => {
  const v = {
    kind: "article",
    title: "Safety reminder",
    summary: "Sample update",
    category: "Awareness",
    owner_name: "Sample team",
    body: "A locally authored sample.",
  };
  const id = (await req("editor", "/api/admin/content", v)).json().id;
  assert.ok(id);
  const path = "/api/admin/content/" + id + "/state";
  assert.equal((await req("employee", "/api/content/" + id)).statusCode, 404);
  assert.equal(
    (await req("employee", path, { action: "publish" })).statusCode,
    403,
  );
  for (const [role, action] of [
    ["editor", "submit"],
    ["reviewer", "approve"],
    ["reviewer", "schedule"],
  ])
    assert.equal(
      (
        await req(
          role,
          path,
          action === "schedule"
            ? { action, when: new Date(Date.now() + 3600000).toISOString() }
            : { action },
        )
      ).statusCode,
      200,
    );
  await tick(db);
  assert.equal((await req("employee", "/api/content/" + id)).statusCode, 404);
  // Advance only this test fixture's durable schedule.
  await db.rows("UPDATE jobs SET run_at=now() WHERE publication=$1", [id]);
  await db.rows("UPDATE publications SET publish_at=now() WHERE id=$1", [id]);
  await tick(db);
  await tick(db);
  assert.equal((await req("employee", "/api/content/" + id)).statusCode, 200);
  assert.equal(
    (
      await db.rows(
        "SELECT id FROM audit WHERE action='schedule.process' AND target=$1",
        [id],
      )
    ).length,
    1,
  );
});
async function take(scope: string, enrollment: string, pass: boolean) {
  const route = "/api/enroll/" + enrollment;
  const res = await req("employee", route + "/quiz/" + scope, {});
  assert.equal(res.statusCode, 200, res.body);
  const a = res.json();
  assert.ok(!res.body.includes('"correct"'));
  const [stored] = await db.rows("SELECT items FROM attempts WHERE id=$1", [
    a.id,
  ]);
  const answers: Record<string, string> = {};
  for (const q of stored.items)
    answers[q.id] = pass
      ? q.correct
      : q.options.find((o: any) => o.id !== q.correct).id;
  assert.equal(
    (await req("employee", route + "/submit/" + a.id, { answers, score: 100 }))
      .statusCode,
    400,
  );
  const submitted = await req("employee", route + "/submit/" + a.id, {
    answers,
  });
  assert.equal(submitted.statusCode, 200, submitted.body);
  assert.equal(submitted.json().passed, pass);
  assert.deepEqual(
    (await req("employee", route + "/submit/" + a.id, { answers })).json(),
    submitted.json(),
  );
  return a.items.length;
}
test("all five modules, failure, retry, final, certificate and persisted reporting", async () => {
  const route = "/api/enroll/" + eid;
  const detail = (await req("employee", route)).json();
  assert.equal(detail.modules.length, 5);
  assert.equal(
    (await req("employee", route + "/quiz/final", {})).statusCode,
    403,
  );
  assert.equal(
    (
      await req(
        "employee",
        route + "/lesson/" + detail.modules[1].lessons[0].id + "/video",
      )
    ).statusCode,
    403,
  );
  for (const [i, m] of detail.modules.entries()) {
    assert.equal(
      (await req("employee", route + "/quiz/" + m.id, {})).statusCode,
      403,
    );
    for (const l of m.lessons) {
      const path = route + "/lesson/" + l.id + "/progress";
      assert.equal(
        (await req("employee", path, { completed: true })).statusCode,
        400,
      );
      await req("employee", path, { position: 0, begin: true });
      const skip = await req("employee", path, { position: 60 });
      assert.equal(skip.json().completed, false);
      // Advance server-side elapsed time for a deterministic integration test.
      for (const pos of [14, 28, 42, 55]) {
        await db.rows(
          "UPDATE progress SET touched=clock_timestamp()-interval '15 seconds' WHERE enrollment=$1 AND lesson=$2",
          [eid, l.id],
        );
        assert.equal(
          (await req("employee", path, { position: pos })).statusCode,
          200,
        );
      }
    }
    if (!i) {
      await take(m.id, eid, false);
      assert.equal(
        (await req("employee", route)).json().modules[1].unlocked,
        false,
      );
    }
    assert.equal(await take(m.id, eid, true), 2);
  }
  assert.equal(await take("final", eid, true), 20);
  const home = (await req("employee", "/api/home")).json();
  assert.equal(home.certificates.length, 1);
  assert.equal(home.certificates[0].revision, 1);
  const report = (await req("reviewer", "/api/admin/report")).json();
  assert.equal(report.completed, 1);
  assert.equal(report.eligible, 6);
  assert.equal(report.assigned, 12);
  const csv = await req("reviewer", "/api/admin/report.csv");
  assert.equal(csv.statusCode, 200);
  assert.match(csv.body, /first_score/);
});
test("standalone assessment uses its own assignment and does not issue a course badge", async () => {
  assert.equal(await take("final", aid, true), 4);
  assert.equal((await db.rows("SELECT id FROM certificates")).length, 1);
});
test("revocation and expiry apply to existing sessions", async () => {
  await db.rows("UPDATE people SET active=false WHERE id=$1", [
    demoIds.trainer,
  ]);
  assert.equal((await req("trainer", "/api/home")).statusCode, 401);
  await db.rows(
    "UPDATE sessions SET expires=now()-interval '1 hour' WHERE person=$1",
    [demoIds.editor],
  );
  assert.equal((await req("editor", "/api/home")).statusCode, 401);
  await assert.rejects(db.rows("UPDATE audit SET action='changed'"));
});
test("version authoring is restricted; definitions are reusable and historical versions survive", async () => {
  await db.rows("UPDATE people SET active=true WHERE id=$1", [demoIds.trainer]);
  const h = (await req("employee", "/api/home")).json();
  const version = h.enrollments.find((e: any) => e.kind === "course").version;
  assert.equal(
    (await req("employee", "/api/admin/versions/" + version)).statusCode,
    403,
  );
  const r = await req("trainer", "/api/admin/versions/" + version);
  assert.equal(r.statusCode, 200, r.body);
  const original = r.json();
  assert.equal(original.modules.length, 5);
  assert.equal(original.modules[0].final.length, 4);
  const changed = await req("trainer", "/api/admin/versions", {
    ...original,
    title: "Revised essentials",
    pass: 90,
  });
  assert.equal(changed.statusCode, 200, changed.body);
  assert.equal(changed.json().revision, 2);
  const future = new Date(Date.now() + 86400000).toISOString(),
    due = new Date(Date.now() + 86400000 * 10).toISOString();
  const assign = {
    person: demoIds.employee,
    version: changed.json().id,
    opens: future,
    due,
  };
  assert.equal(
    (await req("trainer", "/api/admin/assign", assign)).json().count,
    1,
  );
  assert.equal(
    (await req("trainer", "/api/admin/assign", assign)).json().count,
    0,
  );
  const [e] = await db.rows("SELECT id FROM enrollments WHERE version=$1", [
    changed.json().id,
  ]);
  assert.equal((await req("employee", "/api/enroll/" + e.id)).statusCode, 404);
  assert.equal(
    (await req("employee", "/api/home")).json().certificates[0].revision,
    1,
  );
});
test("expired completions generate one renewal across repeated worker runs", async () => {
  const [e] = await db.rows("SELECT version FROM enrollments WHERE id=$1", [
    eid,
  ]);
  await req("trainer", "/api/admin/renewals", {
    version: e.version,
    due_days: 14,
  });
  await db.rows(
    "UPDATE enrollments SET completed=now()-interval '366 days' WHERE id=$1",
    [eid],
  );
  await tick(db);
  await tick(db);
  assert.equal(
    (await db.rows("SELECT previous FROM renewals WHERE previous=$1", [eid]))
      .length,
    1,
  );
});
test("PDF evidence, scanned media gate and self-role protection", async () => {
  const [cert] = await db.rows("SELECT id FROM certificates LIMIT 1");
  const r = await req("employee", "/api/certificates/" + cert.id + "/pdf");
  assert.equal(r.statusCode, 200);
  assert.equal(r.rawPayload.subarray(0, 4).toString(), "%PDF");
  assert.equal(
    (await req("trainer", "/api/certificates/" + cert.id + "/pdf")).statusCode,
    404,
  );
  assert.equal(
    (await req("reviewer", "/api/admin/report.pdf")).rawPayload
      .subarray(0, 4)
      .toString(),
    "%PDF",
  );
  assert.equal((await req("employee", "/api/admin/media", {})).statusCode, 403);
  assert.equal((await req("trainer", "/api/admin/media", {})).statusCode, 503);
  assert.equal(
    (
      await req("system", "/api/admin/people/" + demoIds.system + "/roles", {
        roles: ["admin"],
        approval: "sample approval",
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await req(
        "employee",
        "/api/admin/people/" + demoIds.employee + "/roles",
        { roles: ["admin"], approval: "sample approval" },
      )
    ).statusCode,
    403,
  );
});

test("training drafts preserve published versions and reject stale edits", async () => {
  await db.rows("UPDATE people SET active=true WHERE id=$1", [demoIds.trainer]);
  const home = (await req("employee", "/api/home")).json();
  const published = home.enrollments.find(
    (entry: { kind: string }) => entry.kind === "course",
  );
  const definition = (
    await req("trainer", "/api/admin/versions/" + published.version)
  ).json();
  definition.title = "Drafted security essentials";
  const draftId = randomUUID();
  const route = "/api/admin/course-drafts/" + draftId;
  assert.equal(
    (await req("employee", route, { revision: 0, definition })).statusCode,
    403,
  );
  const first = await req("trainer", route, { revision: 0, definition });
  assert.equal(first.statusCode, 200, first.body);
  definition.title = "Drafted security essentials, revised";
  const second = await req("trainer", route, {
    revision: first.json().revision,
    definition,
  });
  assert.equal(second.statusCode, 200, second.body);
  assert.equal(
    (
      await req("trainer", route, {
        revision: first.json().revision,
        definition: { ...definition, title: "Stale overwrite" },
      })
    ).statusCode,
    409,
  );
  const stateRoute = route + "/state";
  const archived = await req("trainer", stateRoute, {
    revision: second.json().revision,
    action: "archive",
  });
  const restored = await req("trainer", stateRoute, {
    revision: archived.json().revision,
    action: "restore",
  });
  const released = await req("trainer", stateRoute, {
    revision: restored.json().revision,
    action: "publish",
  });
  assert.equal(released.statusCode, 200, released.body);
  const [latest] = await db.rows(
    "SELECT v.revision,v.title FROM versions v WHERE v.id=$1",
    [released.json().published_version],
  );
  const [original] = await db.rows(
    "SELECT revision,title FROM versions WHERE id=$1",
    [published.version],
  );
  assert.equal(original.revision, 1);
  assert.ok(latest.revision > original.revision);
  assert.equal(latest.title, definition.title);
  assert.notEqual(original.title, latest.title);
});

test("Bianca can upload a heading picture and approve and schedule her own publication without a summary", async () => {
  const bytes = await sharp({
    create: { width: 24, height: 24, channels: 3, background: "#345daa" },
  })
    .png()
    .toBuffer();
  assert.equal(
    (
      await req("employee", "/api/admin/publication-images", {
        data: bytes.toString("base64"),
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await req("bianca", "/api/admin/publication-images", {
        data: Buffer.from("<svg></svg>").toString("base64"),
      })
    ).statusCode,
    400,
  );
  const image = await req("bianca", "/api/admin/publication-images", {
    data: bytes.toString("base64"),
  });
  assert.equal(image.statusCode, 200, image.body);
  const picture = image.json().id;
  assert.equal(
    (await req("employee", "/api/publication-images/" + picture)).statusCode,
    404,
  );
  const publication = {
    kind: "article",
    title: "Bianca awareness article",
    body: "Verify the request using an established contact channel.",
    category: "Awareness",
    owner_name: "Bianca Saunar",
    image: picture,
  };
  const saved = await req("bianca", "/api/admin/content", publication);
  assert.equal(saved.statusCode, 200, saved.body);
  const id = saved.json().id;
  const removed = await req("bianca", "/api/admin/content", {
    ...publication,
    id,
    edit_version: saved.json().edit_version,
    image: null,
  });
  assert.equal(removed.statusCode, 200, removed.body);
  const restored = await req("bianca", "/api/admin/content", {
    ...publication,
    id,
    edit_version: removed.json().edit_version,
  });
  assert.equal(restored.statusCode, 200, restored.body);
  for (const action of ["submit", "approve"]) {
    const response = await req(
      "bianca",
      "/api/admin/content/" + id + "/state",
      { action },
    );
    assert.equal(response.statusCode, 200, response.body);
  }
  const scheduled = await req("bianca", "/api/admin/content/" + id + "/state", {
    action: "schedule",
    when: new Date(Date.now() + 3600000).toISOString(),
  });
  assert.equal(scheduled.statusCode, 200, scheduled.body);
  await db.rows("UPDATE publications SET publish_at=now() WHERE id=$1", [id]);
  await db.rows("UPDATE jobs SET run_at=now() WHERE publication=$1", [id]);
  await tick(db);
  const content = await req("employee", "/api/content/" + id);
  assert.equal(content.statusCode, 200);
  assert.equal(content.json().summary, "");
  assert.equal(content.json().image, picture);
  const served = await req("employee", "/api/publication-images/" + picture);
  assert.equal(served.statusCode, 200);
  assert.equal(served.headers["content-type"], "image/webp");
});
