/**
 * Mock Django API for Playwright (no real backend, no database). Start with
 * `node tests/e2e/mock-api/server.ts` (Node 24 strips the types). Listens on MOCK_API_PORT.
 *
 * Every sign-in creates an isolated "world" (deep copy of the seed), keyed by a session id
 * carried inside the JWT-shaped access token, so parallel tests never share writes.
 * Test-only control endpoints live under /__mock/ (never exposed by the BFF allow-list).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { type Ctx, err, formBody, makeAccessToken, newId, ok, readSid, type Reply, type Route, type Session } from "./kit.ts";
import { allRoutes } from "./routes/index.ts";
import { MFA_CODE, PASSWORD, seed, type World } from "./world.ts";

const PORT = Number(process.env.MOCK_API_PORT ?? 8765);
const ACCESS_TTL = Number(process.env.MOCK_ACCESS_TTL ?? 900);

const sessions = new Map<string, Session>();
const refreshTokens = new Map<string, string>();
const challenges = new Map<string, string>();
let failNext: { path: string; status: number; code: string } | null = null;

function issue(sid: string): { access: string; refresh: string } {
  const s = sessions.get(sid);
  const refresh = `rt.${sid}.${newId("r")}`;
  refreshTokens.set(refresh, sid);
  return { access: makeAccessToken(sid, s?.world.people.find((p) => p.email === s.email)?.id ?? "u", ACCESS_TTL), refresh };
}

function startSession(email: string, world?: World): string {
  const sid = newId("sid");
  sessions.set(sid, { sid, email, world: world ?? seed() });
  return sid;
}

function userFor(s: Session) {
  const p = s.world.people.find((x) => x.email === s.email);
  return { id: p?.id, email: s.email, first_name: p?.first_name, last_name: p?.last_name };
}

const authRoutes: Record<string, (c: Ctx) => Reply> = {
  "POST /api/v1/auth/login/": (c) => {
    const email = String(c.body.email ?? "").toLowerCase();
    const w = seed();
    const p = w.people.find((x) => x.email === email);
    if (email === "locked@demo.cm") return err(403, "ACCOUNT_LOCKED", "Account locked.");
    if (email === "ratelimit@demo.cm") return err(429, "RATE_LIMIT_EXCEEDED", "Too many attempts.");
    if (!p || c.body.password !== PASSWORD) return err(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    if (p.mfa) {
      const challenge = newId("ch");
      challenges.set(challenge, email);
      return ok({ mfa_required: true, challenge, method: p.mfa });
    }
    const sid = startSession(email, w);
    return ok({ ...issue(sid), user: userFor(sessions.get(sid)!) });
  },
  "POST /api/v1/auth/mfa/challenge/verify/": (c) => {
    const email = challenges.get(String(c.body.challenge ?? ""));
    if (!email) return err(400, "MFA_CHALLENGE_EXPIRED", "Challenge expired.");
    if (c.body.code !== MFA_CODE) return err(400, "INVALID_MFA_CODE", "Invalid code.", "code");
    challenges.delete(String(c.body.challenge));
    const sid = startSession(email);
    return ok({ ...issue(sid), user: userFor(sessions.get(sid)!) });
  },
  "POST /api/v1/auth/mfa/challenge/resend/": (c) => (challenges.has(String(c.body.challenge ?? "")) ? ok({ sent: true }) : err(400, "MFA_CHALLENGE_EXPIRED", "Challenge expired.")),
  "POST /api/v1/auth/refresh/": (c) => {
    const sid = refreshTokens.get(String(c.body.refresh ?? ""));
    if (!sid || !sessions.has(sid)) return err(401, "TOKEN_INVALID", "Refresh token invalid.");
    refreshTokens.delete(String(c.body.refresh));
    return ok(issue(sid));
  },
  "POST /api/v1/auth/logout/": (c) => {
    const sid = refreshTokens.get(String(c.body.refresh ?? ""));
    if (sid) sessions.delete(sid);
    return { status: 204 };
  },
};

/** Test control plane: reset, inject failures, edit a session's world (shared-data scenarios). */
function control(c: Ctx): Reply {
  if (c.path === "/__mock/health") return ok({ sessions: sessions.size });
  if (c.path === "/__mock/reset") {
    sessions.clear();
    refreshTokens.clear();
    challenges.clear();
    failNext = null;
    return ok({ reset: true });
  }
  if (c.path === "/__mock/fail-next") {
    failNext = { path: String(c.body.path), status: Number(c.body.status ?? 500), code: String(c.body.code ?? "SERVER_ERROR") };
    return ok(failNext);
  }
  const m = /^\/__mock\/world\/([^/]+)$/.exec(c.path);
  if (m) {
    const s = sessions.get(m[1]!);
    if (!s) return err(404, "NOT_FOUND", "No such session.");
    if (c.method === "GET") return ok(s.world);
    // Body: {op: "push"|"set"|"patch", key: "rows.tasks", value, match?: {id}}
    const parts = String(c.body.key).split(".");
    let target = s.world as unknown as Record<string, unknown>;
    for (const p of parts.slice(0, -1)) target = (target[p] ??= {}) as Record<string, unknown>;
    const last = parts[parts.length - 1]!;
    if (c.body.op === "push") ((target[last] ??= []) as unknown[]).push(c.body.value);
    else if (c.body.op === "patch") {
      const list = (target[last] ?? []) as Record<string, unknown>[];
      const match = c.body.match as Record<string, unknown>;
      const row = list.find((r) => Object.entries(match).every(([k, v]) => r[k] === v));
      if (!row) return err(404, "NOT_FOUND", "No matching row.");
      Object.assign(row, c.body.value);
    } else target[last] = c.body.value;
    return ok({ updated: true });
  }
  return err(404, "NOT_FOUND", "Unknown control endpoint.");
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  if (!chunks.length) return {};
  const type = String(req.headers["content-type"] ?? "");
  if (type.startsWith("multipart/form-data")) {
    return formBody(await new Request("http://mock.local/", { method: "POST", headers: { "content-type": type }, body: Buffer.concat(chunks) }).formData());
  }
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { _raw: parsed };
  } catch {
    return { _raw: text };
  }
}

function send(res: ServerResponse, reply: Reply) {
  const headers: Record<string, string> = { ...reply.headers };
  if (reply.body !== undefined && reply.status !== 204) headers["content-type"] = headers["content-type"] ?? "application/json";
  res.writeHead(reply.status, headers);
  if (reply.body === undefined || reply.status === 204) return res.end();
  res.end(typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body));
}

function match(routes: Route[], method: string, path: string): { r: Route; params: Record<string, string> } | null {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.pattern.exec(path);
    if (m) return { r, params: { ...(m.groups ?? {}) } };
  }
  return null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://mock");
  const method = (req.method ?? "GET").toUpperCase();
  const body = method === "GET" || method === "HEAD" ? {} : await readBody(req);
  const auth = req.headers.authorization ?? "";
  const sid = auth.startsWith("Bearer ") ? readSid(auth.slice(7)) : null;
  const session = sid ? (sessions.get(sid) ?? null) : null;
  const ctx: Ctx = { method, path: url.pathname, query: url.searchParams, params: {}, body, headers: req.headers, session };
  try {
    if (url.pathname.startsWith("/__mock/")) return send(res, control(ctx));
    if (failNext && url.pathname === failNext.path) {
      const f = failNext;
      failNext = null;
      return send(res, err(f.status, f.code, "Injected failure."));
    }
    const a = authRoutes[`${method} ${url.pathname}`];
    if (a) return send(res, a(ctx));
    const found = match(allRoutes, method, url.pathname);
    if (!found) return send(res, err(404, "NOT_FOUND", `No mock for ${method} ${url.pathname}`));
    if (found.r.auth && !session) return send(res, err(401, "NOT_AUTHENTICATED", "Authentication credentials were not provided."));
    // Web writes on versioned records need If-Match (428), as the backend enforces for surface WEB.
    ctx.params = found.params;
    return send(res, await found.r.handler(ctx));
  } catch (e) {
    console.error(e);
    return send(res, err(500, "SERVER_ERROR", e instanceof Error ? e.message : "error"));
  }
});

// The Next server reuses idle keep-alive sockets (undici closes them after 4 s). With Node's 5 s
// default a busy host can close a socket the client is reusing ("fetch failed"): keep them longer here.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.listen(PORT, "127.0.0.1", () => console.log(`mock API listening on http://127.0.0.1:${PORT}`));
