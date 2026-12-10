import PDFDocument from "pdfkit";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { audit } from "./db.ts";
import { user, type Context } from "./auth.ts";
import { check } from "./rules.ts";
import { filters, report } from "./admin.ts";
function pdf(title: string, lines: string[]) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 54,
    info: { Title: title },
  });
  doc
    .fontSize(13)
    .fillColor("#176754")
    .text("iSecure Hub  /  iSupport Worldwide")
    .moveDown(2)
    .fontSize(25)
    .fillColor("#132f34")
    .text(title)
    .moveDown();
  for (const line of lines) doc.fontSize(12).text(line).moveDown(0.7);
  doc.end();
  return doc;
}
export function evidence(app: FastifyInstance, c: Context) {
  app.get("/api/certificates/:id/pdf", async (req, rep) => {
    const p = user(req),
      { id } = z.object({ id: z.uuid() }).parse(req.params);
    const [v] = await c.db.rows(
      "SELECT c.* FROM certificates c JOIN enrollments e ON e.id=c.enrollment WHERE c.id=$1 AND e.person=$2",
      [id, p.id],
    );
    check(v, 404, "Certificate unavailable.");
    return rep
      .type("application/pdf")
      .header(
        "Content-Disposition",
        'attachment; filename="learning-certificate.pdf"',
      )
      .send(
        pdf("Certificate of completion", [
          v.holder,
          v.title,
          "Version " + v.revision,
          "Final score " + v.score + "%",
          "Completed " + new Date(v.issued).toISOString(),
          "Certificate identifier " + v.id,
        ]),
      );
  });
  app.get("/api/admin/report.pdf", async (req, rep) => {
    const p = user(req, "report"),
      f = filters.parse(req.query);
    const r = await c.db.tx(async (tx) => {
      const r = await report(tx, f);
      await audit(tx, p.id, "report.export.pdf", JSON.stringify(f), req.id);
      return r;
    });
    return rep
      .type("application/pdf")
      .header(
        "Content-Disposition",
        'attachment; filename="awareness-summary.pdf"',
      )
      .send(
        pdf("Security awareness summary", [
          "Generated " + r.generated,
          "Reporting period (assignment date, Manila): " +
            (f.from ?? "Earliest") +
            " through " +
            (f.to ?? "Latest"),
          "Department: " +
            (f.department ?? "All") +
            "; version: " +
            (f.version ?? "All") +
            "; status: " +
            (f.status ?? "All"),
          "Eligible active employees: " + r.eligible,
          "Matching assignments: " + r.assigned,
          "Completed: " + r.completed,
          "Overdue: " + r.overdue,
          "Completion rate: " +
            (r.assigned ? ((100 * r.completed) / r.assigned).toFixed(1) : "0") +
            "%",
          "Each assignment counts once. The denominator is all matching assignments for active roster members. Employees who have never signed in are included.",
        ]),
      );
  });
}
