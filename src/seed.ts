import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { postgres, type Db } from "./db.ts";
import { courseInput, createVersion } from "./curriculum.ts";
export const demoIds = {
  bianca: "10000000-0000-4000-8000-000000000006",
  employee: "10000000-0000-4000-8000-000000000001",
  trainer: "10000000-0000-4000-8000-000000000002",
  reviewer: "10000000-0000-4000-8000-000000000003",
  editor: "10000000-0000-4000-8000-000000000004",
  system: "10000000-0000-4000-8000-000000000005",
};
export async function seed(db: Db) {
  if (process.env.NODE_ENV !== "development")
    throw Error("Samples require NODE_ENV=development.");
  const modules = JSON.parse(await readFile("sample/curriculum.json", "utf8"));
  await db.tx(async (tx) => {
    await tx.rows("SELECT pg_advisory_xact_lock(420018)");
    if ((await tx.rows("SELECT id FROM people LIMIT 1")).length) return;
    const [d] = await tx.rows(
      "INSERT INTO departments(name) VALUES('Client Services') RETURNING id",
    );
    for (const [key, id] of Object.entries(demoIds)) {
      const names: Record<string, string> = {
        employee: "Alex Rivera",
        bianca: "Bianca Saunar",
        trainer: "Sam Lee",
        reviewer: "Morgan Cruz",
        editor: "Jo Tan",
        system: "Drew Park",
      };
      await tx.rows(
        "INSERT INTO people(id,oid,name,department) VALUES($1,$1,$2,$3)",
        [id, names[key], d.id],
      );
      if (key !== "employee")
        await tx.rows("INSERT INTO grants VALUES($1,$2)", [id, "admin"]);
    }
    const v = await createVersion(
      tx,
      courseInput.parse({
        kind: "course",
        title: "Information security essentials",
        modules,
        validity: 365,
      }),
    );
    const a = await createVersion(
      tx,
      courseInput.parse({
        kind: "assessment",
        title: "Phishing awareness check",
        questions: modules[3].final,
      }),
    );
    for (const id of Object.values(demoIds))
      for (const ver of [v, a])
        await tx.rows(
          "INSERT INTO enrollments(person,version,due) VALUES($1,$2,now()+interval '14 days')",
          [id, ver.id],
        );
    const docs = [
      [
        "article",
        "Pause before you click",
        "A quick guide to spotting unusual requests in your inbox.",
        "Threat awareness",
        "Check the sender and the request. If an unexpected message asks you to act urgently, use a known contact channel to verify it. Report suspicious messages through the approved route.",
      ],
      [
        "article",
        "Share files with care",
        "Choose the right audience before you share a document.",
        "Data protection",
        "Check the recipient list, access level, and expiry. A link intended for one teammate can reach a much wider audience when access is unrestricted.",
      ],
      [
        "announcement",
        "Your awareness training is ready",
        "Open My Training to begin your assigned learning path.",
        "Learning update",
        "You can pause between lessons and resume from the same place the next time you sign in.",
      ],
      [
        "policy",
        "Information handling guide",
        "A demonstration policy reference for practicing acknowledgment.",
        "Data handling",
        "This development-only reference illustrates versioned acknowledgments. Consult the approved company policy repository for official requirements.",
      ],
      [
        "tip",
        "Verify unexpected requests",
        "Confirm unusual requests using a contact method you already trust.",
        "Security tip",
        "If a message asks you to share sensitive information, pause and confirm the request independently.",
      ],
    ];
    for (const [kind, title, summary, category, body] of docs)
      await tx.rows(
        `INSERT INTO publications(kind,title,summary,category,body,owner_name,classification,status,publish_at,needs_ack,pinned) VALUES($1,$2,$3,$4,$5,'Demo editorial team','Internal','Published',now(),$6,$7)`,
        [
          kind,
          title,
          summary,
          category,
          "Development sample. " + body,
          kind === "policy",
          kind === "announcement",
        ],
      );
  });
  await db.tx(async (tx) => {
    await tx.rows(
      "INSERT INTO people(id,oid,name,department) SELECT $1,$1,\'Bianca Saunar\',id FROM departments ORDER BY name LIMIT 1 ON CONFLICT(id) DO NOTHING",
      [demoIds.bianca],
    );
    await tx.rows(
      "INSERT INTO grants(person,role) VALUES($1,\'admin\') ON CONFLICT DO NOTHING",
      [demoIds.bianca],
    );
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
  const db = postgres(process.env.DATABASE_URL);
  try {
    await seed(db);
  } finally {
    await db.close();
  }
}
