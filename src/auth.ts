import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import * as oidc from "openid-client";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { audit, type Db } from "./db.ts";
import { Problem, allowed, check, type Right, type Role } from "./rules.ts";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("base64url");
export interface Person {
  id: string;
  name: string;
  department: string | null;
  roles: Role[];
  created_at: Date;
}
export interface Context {
  objects?: import("./media.ts").PrivateObjects;
  db: Db;
  origin: string;
  production: boolean;
  media: string;
  hosts: string[];
  local: boolean;
}
declare module "fastify" {
  interface FastifyRequest {
    person: Person | null;
  }
}
const cookie = (c: Context) => (c.production ? "__Host-isecure" : "isecure");
const options = (c: Context) => ({
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: c.production,
});
export function user(req: FastifyRequest, right?: Right): Person {
  check(req.person, 401, "Your session has ended. Sign in to continue.");
  if (right)
    check(
      allowed(req.person.roles, right),
      403,
      "Your role does not permit this action.",
    );
  return req.person;
}
export async function session(
  c: Context,
  person: string,
  reply: FastifyReply,
  requestId: string,
) {
  const raw = token();
  await c.db.tx(async (tx) => {
    const [active] = await tx.rows(
      "SELECT active FROM people WHERE id=$1 FOR UPDATE",
      [person],
    );
    check(active?.active, 403, "An active roster entry is required.");
    await tx.rows(
      "INSERT INTO sessions(digest,person,expires) VALUES ($1,$2,now()+interval '8 hours')",
      [hash(raw), person],
    );
    await audit(tx, person, "session.open", person, requestId);
  });
  reply.setCookie(cookie(c), raw, { ...options(c), maxAge: 28800 });
}
export async function rate(db: Db, key: string, max: number) {
  const [r] = await db.rows(
    `INSERT INTO limits(key,hits,until_at) VALUES($1,1,now()+interval '1 minute')
    ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN limits.until_at<=now() THEN 1 ELSE limits.hits+1 END,
    until_at=CASE WHEN limits.until_at<=now() THEN excluded.until_at ELSE limits.until_at END RETURNING hits`,
    [hash(key)],
  );
  check(r.hits <= max, 429, "Too many requests. Try again in a minute.");
}
export function security(app: FastifyInstance, c: Context) {
  app.decorateRequest("person", null);
  app.addHook("onRequest", async (req, rep) => {
    rep
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "no-referrer")
      .header("X-Frame-Options", "DENY")
      .header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
      .header(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
      );
    if (c.production)
      rep.header("Strict-Transport-Security", "max-age=31536000");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method))
      check(
        req.headers.origin === c.origin,
        403,
        "The request origin could not be verified.",
      );
    const path = req.url.split("?")[0];
    if (path.startsWith("/auth/")) await rate(c.db, "auth:" + req.ip, 40);
    if (!path.startsWith("/api/") && path !== "/auth/logout") return;
    const raw = req.cookies[cookie(c)];
    if (raw && raw.length === 43) {
      const [p] = await c.db.rows<Person>(
        `SELECT p.id,p.name,p.department,s.created_at,ARRAY(SELECT role FROM grants WHERE person=p.id) roles
      FROM sessions s JOIN people p ON p.id=s.person WHERE s.digest=$1 AND s.expires>now() AND p.active`,
        [hash(raw)],
      );
      req.person = p ?? null;
    }
    user(req);
    if (req.method === "POST") await rate(c.db, "write:" + req.person!.id, 120);
  });
  app.post("/auth/logout", async (req, rep) => {
    await c.db.rows("DELETE FROM sessions WHERE digest=$1", [
      hash(req.cookies[cookie(c)] ?? ""),
    ]);
    rep.clearCookie(cookie(c), options(c));
    return { ok: true };
  });
}
export function entra(app: FastifyInstance, c: Context) {
  const tenant = z.uuid().parse(process.env.ENTRA_TENANT_ID),
    client = z.uuid().parse(process.env.ENTRA_CLIENT_ID);
  const secret = z.string().min(1).parse(process.env.ENTRA_CLIENT_SECRET);
  const issuer = new URL(
    "https://login.microsoftonline.com/" + tenant + "/v2.0",
  );
  const redirect = c.origin + "/auth/callback",
    flowName = c.production ? "__Host-isecure-flow" : "isecure-flow";
  let metadata: Promise<oidc.Configuration> | undefined;
  const config = () =>
    (metadata ??= oidc.discovery(issuer, client, secret).catch((e) => {
      metadata = undefined;
      throw e;
    }));
  app.get("/auth/login", async (_req, rep) => {
    const verifier = oidc.randomPKCECodeVerifier(),
      state = oidc.randomState(),
      nonce = oidc.randomNonce(),
      binding = token();
    const url = oidc.buildAuthorizationUrl(await config(), {
      scope: "openid profile",
      prompt: "login",
      max_age: "300",
      redirect_uri: redirect,
      state,
      nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
    });
    await c.db.rows(
      "INSERT INTO auth_flows VALUES($1,$2,$3,$4,now()+interval '5 minutes')",
      [hash(binding), state, nonce, verifier],
    );
    return rep
      .setCookie(flowName, binding, { ...options(c), maxAge: 300 })
      .redirect(url.href);
  });
  app.get("/auth/callback", async (req, rep) => {
    const [flow] = await c.db.rows(
      "DELETE FROM auth_flows WHERE digest=$1 AND expires>now() RETURNING *",
      [hash(req.cookies[flowName] ?? "")],
    );
    rep.clearCookie(flowName, options(c));
    check(flow, 403, "Sign-in expired. Start again.");
    let claims;
    try {
      const tokens = await oidc.authorizationCodeGrant(
        await config(),
        new URL(redirect + new URL(req.url, c.origin).search),
        {
          maxAge: 300,
          expectedState: flow.state,
          expectedNonce: flow.nonce,
          pkceCodeVerifier: flow.verifier,
          idTokenExpected: true,
        },
      );
      claims = tokens.claims();
    } catch {
      throw new Problem(403, "Sign-in verification failed. Start again.");
    }
    check(
      claims?.tid === tenant && z.uuid().safeParse(claims.oid).success,
      403,
      "This identity is outside the permitted tenant.",
    );
    const [p] = await c.db.rows(
      "SELECT id FROM people WHERE oid=$1 AND active",
      [claims.oid],
    );
    check(p, 403, "Contact your administrator about roster access.");
    await session(c, p.id, rep, req.id);
    return rep.redirect("/");
  });
}
