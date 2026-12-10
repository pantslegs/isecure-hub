import type { FastifyInstance } from "fastify";
import PDFDocument from "pdfkit";
import { strToU8, zipSync } from "fflate";
import { z } from "zod";
import { audit } from "./db.ts";
import { user, type Context } from "./auth.ts";
import { allowed, csvCell, Problem } from "./rules.ts";
import { trendData, trendFilters, type Filter } from "./trend-data.ts";

type Cell = number | string | null;
type Report = Awaited<ReturnType<typeof trendData>>;
function exportRows(r: Report): Cell[][] {
  const rows: Cell[][] = [
    ["iSecure Hub | Compliance analytics"],
    ["Generated", r.generated],
    ["Coverage begins", r.baseline],
    ["Filters", JSON.stringify(r.filters)],
    ["Target (%)", r.target],
    ["Definition", r.definition],
    [],
    [
      "Period",
      "Evidence",
      "Compliant employees",
      "Eligible employees",
      "Completion (%)",
      "Change (pp)",
      "In progress",
      "Not started",
      "Overdue",
      "New completions",
      "Completed on time",
      "Mean assessment score (%)",
    ],
  ];
  for (const p of r.points)
    rows.push([
      p.label,
      p.available
        ? p.partial
          ? "Partial period"
          : "Recorded"
        : "No historical evidence",
      p.available ? p.completed : null,
      p.available ? p.total : null,
      p.rate,
      p.change,
      ...["In progress", "Not started", "Overdue"].map((s) =>
        p.available ? p.states[s] : null,
      ),
      p.available ? p.achievements : null,
      p.available ? p.ontime : null,
      p.assessment,
    ]);
  rows.push([], ["Period", "Department", "Compliant", "Eligible"]);
  for (const p of r.points)
    for (const d of p.departments)
      rows.push([p.label, d.department, d.completed, d.total]);
  rows.push(
    [],
    ["Period", "Knowledge domain", "Correct responses", "Responses"],
  );
  for (const p of r.points)
    for (const d of p.domains)
      rows.push([p.label, d.domain, d.correct, d.responses]);
  return rows;
}
const esc = (v: string) =>
  v
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function workbook(rows: Cell[][]) {
  const sheet = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((v, j) => {
            const ref = String.fromCharCode(65 + j) + (i + 1);
            return typeof v === "number"
              ? '<c r="' + ref + '"><v>' + v + "</v></c>"
              : '<c r="' +
                  ref +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  esc(v ?? "") +
                  "</t></is></c>";
          })
          .join("") +
        "</row>",
    )
    .join("");
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
  const parts = {
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":
      '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="r1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Compliance trends" sheetId="1" r:id="r1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="r1" Type="' +
      rel +
      '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":
      '<worksheet xmlns="' +
      ns +
      '"><cols><col min="1" max="12" width="24" customWidth="1"/></cols><sheetData>' +
      sheet +
      "</sheetData></worksheet>",
  };
  return Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(parts).map(([k, v]) => [k, strToU8(v)]),
      ),
    ),
  );
}
export function trends(app: FastifyInstance, c: Context) {
  const build = async (f: Filter) => {
    try {
      return await c.db.tx(async (tx) => {
        await tx.rows(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY",
        );
        const [clock] = await tx.rows("SELECT transaction_timestamp() AS at");
        return trendData(tx, f, new Date(clock.at));
      });
    } catch (e) {
      if (e instanceof RangeError) throw new Problem(400, e.message);
      throw e;
    }
  };
  app.get("/api/admin/trend-options", async (req) => {
    const actor = user(req, "report");
    return {
      manageTarget: allowed(actor.roles, "settings"),
      departments: await c.db.rows(
        "SELECT id,name FROM departments ORDER BY name",
      ),
      versions: await c.db.rows(
        "SELECT v.id,v.title,v.revision,p.kind,p.id program,p.name FROM versions v JOIN programs p ON p.id=v.program ORDER BY p.name,v.revision",
      ),
      domains: await c.db.rows(
        "SELECT DISTINCT domain FROM questions ORDER BY domain",
      ),
    };
  });
  app.get("/api/admin/trends", async (req) => {
    user(req, "report");
    return build(trendFilters.parse(req.query));
  });
  app.post("/api/admin/trends/target", async (req) => {
    const actor = user(req, "settings");
    const { target } = z
      .object({ target: z.number().min(0).max(100) })
      .strict()
      .parse(req.body);
    return c.db.tx(async (tx) => {
      await tx.rows(
        "INSERT INTO settings VALUES('compliance_target',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        [String(target)],
      );
      await audit(tx, actor.id, "report.target", String(target), req.id);
      return { target };
    });
  });
  for (const ext of ["csv", "xlsx", "pdf"] as const)
    app.get("/api/admin/trends." + ext, async (req, rep) => {
      const actor = user(req, "report"),
        f = trendFilters.parse(req.query),
        data = await build(f),
        rows = exportRows(data);
      await audit(
        c.db,
        actor.id,
        "trend.export." + ext,
        JSON.stringify(f),
        req.id,
      );
      rep.header(
        "Content-Disposition",
        'attachment; filename="isecure-compliance.' + ext + '"',
      );
      if (ext === "csv")
        return rep
          .type("text/csv; charset=utf-8")
          .send(
            "\uFEFF" +
              rows.map((row) => row.map(csvCell).join(",")).join("\r\n"),
          );
      if (ext === "xlsx")
        return rep
          .type(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          )
          .send(workbook(rows));
      const pdf = new PDFDocument({ size: "A4", margin: 48 });
      pdf
        .fontSize(22)
        .fillColor("#263d49")
        .text("ISMS completion trend")
        .moveDown(0.5);
      pdf
        .fontSize(10)
        .text("Generated " + data.generated + "  |  Asia/Manila")
        .moveDown()
        .text("Selected filters: " + JSON.stringify(f))
        .text(
          "Target: " +
            (data.target === null ? "Unspecified" : data.target + "%"),
        )
        .moveDown()
        .text(data.definition)
        .moveDown();
      for (const p of data.points) {
        pdf.fontSize(12).text(p.label + (p.partial ? " (partial)" : ""));
        pdf
          .fontSize(10)
          .text(
            !p.available
              ? "Historical data unavailable."
              : p.total
                ? p.completed +
                  " of " +
                  p.total +
                  " employees compliant (" +
                  p.rate +
                  "%). Change: " +
                  (p.change ?? "N/A") +
                  " pp."
                : "No eligible assignments.",
          );
        if (p.available)
          pdf
            .text(
              "New completions: " +
                p.achievements +
                "; on time: " +
                p.ontime +
                "; assessment mean: " +
                (p.assessment ?? "N/A"),
            )
            .moveDown(0.5);
      }
      pdf.end();
      return rep.type("application/pdf").send(pdf);
    });
}
