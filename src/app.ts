import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { ZodError } from "zod";
import { audit } from "./db.ts";
import { security, type Context } from "./auth.ts";
import { Problem } from "./rules.ts";
import { learning } from "./learning.ts";
import { publicationImages } from "./publication-images.ts";
import { content } from "./content.ts";
import { definitions } from "./definitions.ts";
import { operations } from "./operations.ts";
import { mediaRoutes } from "./media.ts";
import { evidence } from "./evidence.ts";
import { settingsDefaults } from "./defaults.ts";
import { trends } from "./trends.ts";
import { courseDrafts } from "./course-drafts.ts";
import { administration } from "./admin.ts";
export async function appFor(c: Context, frontend = true) {
  const app = Fastify({
    bodyLimit: 1024 * 1024,
    requestTimeout: 30000,
    logger: false,
  });
  await app.register(cookie);
  security(app, c);
  app.get("/health/live", () => ({ live: true }));
  app.get("/health/ready", async () => {
    await c.db
      .rows("SELECT name FROM schema_history WHERE name='001_initial.sql'")
      .then((rows) => {
        if (!rows.length) throw Error("Migration missing");
      });
    return { ready: true };
  });
  app.get("/auth/mode", () => ({ local: c.local }));
  learning(app, c);
  content(app, c);
  publicationImages(app, c);
  administration(app, c);
  settingsDefaults(app, c);
  trends(app, c);
  courseDrafts(app, c);
  mediaRoutes(app, c);
  operations(app, c);
  definitions(app, c);
  evidence(app, c);
  app.setErrorHandler(async (err, req, rep) => {
    const status =
      err instanceof ZodError
        ? 400
        : err instanceof Problem
          ? err.status
          : typeof err === "object" &&
              err !== null &&
              "statusCode" in err &&
              typeof err.statusCode === "number"
            ? err.statusCode
            : 500;
    if ([401, 403].includes(status))
      await audit(
        c.db,
        req.person?.id ?? null,
        "access.denied",
        req.routeOptions.url ?? null,
        req.id,
      ).catch(() => {});
    if (status >= 500)
      console.error(
        JSON.stringify({
          event: "request.error",
          request: req.id,
          route: req.routeOptions.url,
          status,
          code:
            typeof err === "object" && err !== null && "code" in err
              ? err.code
              : undefined,
        }),
      );
    return rep.code(status).send({
      error:
        err instanceof Problem
          ? err.message
          : status === 400
            ? "Check the supplied fields and try again."
            : status === 500
              ? "The service could not complete this request."
              : "Request unavailable.",
      request: req.id,
    });
  });
  if (frontend) {
    const root = resolve("dist"),
      index = await readFile(resolve(root, "index.html"));
    app.get("/mark.svg", async (_req, rep) =>
      rep.type("image/svg+xml").send(await readFile(resolve(root, "mark.svg"))),
    );
    app.get("/appearance.js", async (_req, rep) =>
      rep
        .type("text/javascript")
        .send(await readFile(resolve(root, "appearance.js"))),
    );
    for (const name of await readdir(resolve(root, "assets"))) {
      if (!/^[\w.-]+\.(css|js|webp|png)$/.test(name)) continue;
      const asset = await readFile(resolve(root, "assets", name));
      app.get("/assets/" + name, (_req, rep) =>
        rep
          .type(
            name.endsWith(".webp")
              ? "image/webp"
              : name.endsWith(".png")
                ? "image/png"
                : name.endsWith(".css")
                  ? "text/css"
                  : "text/javascript",
          )
          .send(asset),
      );
    }
    app.setNotFoundHandler((req, rep) =>
      req.method === "GET" && req.url.split("?")[0] === "/"
        ? rep.type("text/html").send(index)
        : rep.code(404).send({ error: "Resource unavailable." }),
    );
  }
  return app;
}
