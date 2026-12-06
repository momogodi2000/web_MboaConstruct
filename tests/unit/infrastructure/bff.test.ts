import { describe, expect, it, vi } from "vitest";
import { type AuthTokenGateway } from "@/application/session/tokens";
import { sessionUseCases } from "@/application/session/use-cases";
import { DomainError } from "@/domain/shared/errors";
import { createBffHandlers, csrfViolation } from "@/infrastructure/bff/handlers";
import { BffSessionGateway } from "@/infrastructure/session/bff-session-gateway";
import { clearSessionCookies, parseCookies, serializeCookie, sessionCookies } from "@/infrastructure/session/cookies";
import { DjangoAuthGateway } from "@/infrastructure/session/django-auth-gateway";
import { createApiClient } from "@/infrastructure/api/client";
import { fakeFetch, token } from "../fixtures";

const NOW = 1_800_000_000;
const fresh = token({ srf: "WEB", exp: NOW + 900 });
const user = { id: "u", email: "a@b.c" };

function gateway(over: Partial<AuthTokenGateway> = {}): AuthTokenGateway {
  return {
    login: vi.fn(async () => ({ kind: "tokens" as const, tokens: { access: fresh, refresh: "r1" }, user: user as never })),
    verifyMfa: vi.fn(async () => ({ kind: "tokens" as const, tokens: { access: fresh, refresh: "r1" }, user: user as never })),
    resendMfa: vi.fn(async () => undefined),
    refresh: vi.fn(async () => ({ access: fresh, refresh: "r2" })),
    logout: vi.fn(async () => undefined),
    ...over,
  };
}

const post = (path: string, body: unknown, headers: Record<string, string> = { "x-ce-csrf": "1" }) =>
  new Request(`http://web.test${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

function handlers(g = gateway(), fetchImpl?: typeof fetch) {
  return createBffHandlers({ apiBaseUrl: "http://django:8000/", secureCookies: true, session: sessionUseCases(g), fetchImpl, now: () => NOW });
}

describe("cookies", () => {
  it("serializes httpOnly SameSite=Lax cookies and parses headers", () => {
    expect(serializeCookie({ name: "a", value: "x y", secure: true, maxAge: 0 })).toBe("a=x%20y; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0");
    expect(sessionCookies({ access: "a", refresh: "r" }, false)).toHaveLength(2);
    expect(clearSessionCookies(false)[0]).toContain("Max-Age=0");
    expect(parseCookies("a=1; b=%20x; bad; =v; c=%E0%A4%A")).toEqual({ a: "1", b: " x", c: "%E0%A4%A" });
    expect(parseCookies(null)).toEqual({});
  });
});

describe("CSRF guard", () => {
  it("requires the custom header and a same-origin Origin on unsafe methods", () => {
    expect(csrfViolation(new Request("http://web.test/x"))).toBe(false);
    expect(csrfViolation(post("/x", {}, {}))).toBe(true);
    expect(csrfViolation(post("/x", {}, { "x-ce-csrf": "1", origin: "http://evil.test" }))).toBe(true);
    expect(csrfViolation(post("/x", {}, { "x-ce-csrf": "1", origin: "http://web.test" }))).toBe(false);
    expect(csrfViolation(post("/x", {}, { "x-ce-csrf": "1", origin: "not a url" }))).toBe(true);
  });
});

describe("BFF session handlers", () => {
  it("login sets httpOnly cookies and never returns tokens", async () => {
    const res = await handlers().login(post("/api/session/login", { email: "a@b.c", password: "p" }));
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).not.toContain(fresh);
    expect(JSON.parse(body)).toMatchObject({ kind: "signed_in" });
    expect(res.headers.getSetCookie().join("\n")).toMatch(/ce_at=.*HttpOnly.*Secure/);
  });

  it("login passes the MFA step and maps errors", async () => {
    const mfa = handlers(gateway({ login: async () => ({ kind: "mfa_required", challenge: "c", method: "email" }) }));
    expect(await (await mfa.login(post("/api/session/login", { email: "a@b.c", password: "p" }))).json()).toEqual({ kind: "mfa_required", challenge: "c", method: "email" });
    const bad = handlers(gateway({ login: async () => { throw new DomainError({ kind: "unauthenticated", status: 401, code: "INVALID_CREDENTIALS", message: "no" }); } }));
    const r = await bad.login(post("/api/session/login", { email: "a@b.c", password: "p" }));
    expect(r.status).toBe(401);
    expect((await r.json()).errors[0].code).toBe("INVALID_CREDENTIALS");
    const crash = handlers(gateway({ login: async () => { throw new Error("boom"); } }));
    expect((await crash.login(post("/api/session/login", { email: "a@b.c", password: "p" }))).status).toBe(502);
    expect((await handlers().login(post("/api/session/login", {}, {}))).status).toBe(403);
    const notJson = new Request("http://web.test/api/session/login", { method: "POST", headers: { "x-ce-csrf": "1" }, body: "{" });
    expect((await handlers().login(notJson)).status).toBe(400);
  });

  it("MFA verify, resend and logout", async () => {
    const g = gateway();
    const h = handlers(g);
    expect((await h.verifyMfa(post("/api/session/mfa", { challenge: "c", code: "1" }))).status).toBe(200);
    expect((await h.resendMfa(post("/api/session/mfa/resend", { challenge: "c" }))).status).toBe(200);
    const failing = handlers(gateway({ resendMfa: async () => { throw new DomainError({ kind: "validation", status: 400, code: "MFA_CHALLENGE_EXPIRED", message: "x" }); } }));
    expect((await failing.resendMfa(post("/api/session/mfa/resend", { challenge: "c" }))).status).toBe(400);
    const verifyFail = handlers(gateway({ verifyMfa: async () => { throw new DomainError({ kind: "validation", status: 400, code: "INVALID_MFA_CODE", message: "x" }); } }));
    expect((await verifyFail.verifyMfa(post("/api/session/mfa", { challenge: "c", code: "1" }))).status).toBe(400);
    const out = await h.logout(post("/api/session/logout", {}, { "x-ce-csrf": "1", cookie: `__Host-ce_at=${fresh}; __Host-ce_rt=r1` }));
    expect(out.headers.getSetCookie().every((c) => c.includes("Max-Age=0"))).toBe(true);
    expect(g.logout).toHaveBeenCalledWith({ access: fresh, refresh: "r1" });
    for (const fn of [h.verifyMfa, h.resendMfa, h.logout]) expect((await fn(post("/x", {}, {}))).status).toBe(403);
  });

  it("refreshes before navigation only when needed", async () => {
    const h = handlers();
    expect(await h.sessionForNavigation(null)).toMatchObject({ authenticated: false });
    expect(await h.sessionForNavigation(`__Host-ce_at=${fresh}; __Host-ce_rt=r1`)).toMatchObject({ authenticated: true, setCookies: [] });
    const rotated = await h.sessionForNavigation(`__Host-ce_at=${token({ exp: NOW + 5 })}; __Host-ce_rt=r1`);
    expect(rotated.authenticated).toBe(true);
    expect(rotated.setCookies).toHaveLength(2);
    expect(rotated.cookieHeader).toContain("__Host-ce_rt=r2");
    const dead = handlers(gateway({ refresh: async () => { throw new Error("401"); } }));
    const gone = await dead.sessionForNavigation("__Host-ce_rt=r1");
    expect(gone.authenticated).toBe(false);
    expect(gone.setCookies[0]).toContain("Max-Age=0");
  });
});

describe("BFF proxy", () => {
  it("forwards allow-listed paths with the bearer token and the web surface", async () => {
    const f = fakeFetch({ "GET /api/v1/auth/me/": [200, { data: { id: "u" } }] });
    const res = await handlers(gateway(), f.impl).forward(new Request("http://web.test/api/bff/api/v1/auth/me/?x=1", { headers: { cookie: `__Host-ce_at=${fresh}; __Host-ce_rt=r1`, "accept-language": "en", "x-evil": "1" } }), ["api", "v1", "auth", "me"]);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const sent = f.calls[0]!;
    expect(sent.url).toBe("http://django:8000/api/v1/auth/me/?x=1");
    expect(sent.headers.get("authorization")).toBe(`Bearer ${fresh}`);
    expect(sent.headers.get("x-client-surface")).toBe("WEB");
    expect(sent.headers.get("accept-language")).toBe("en");
    expect(sent.headers.get("x-evil")).toBeNull();
  });

  it("refuses paths outside the allow-list and traversal", async () => {
    const h = handlers(gateway(), fakeFetch({}).impl);
    expect((await h.forward(new Request("http://web.test/api/bff/admin"), ["admin"])).status).toBe(404);
    expect((await h.forward(new Request("http://web.test/api/bff/x"), ["api", "v1", "..", "admin"])).status).toBe(404);
    expect((await h.forward(post("/api/bff/api/v1/x", {}, {}), ["api", "v1", "x"])).status).toBe(403);
  });

  it("rotates cookies, clears them on 401 and reports an unreachable API", async () => {
    const f = fakeFetch({ "POST /api/v1/things/": [201, { data: {} }], "GET /api/v1/gone/": [401, { errors: [] }], "DELETE /api/v1/x/": [204, null] });
    const h = handlers(gateway(), f.impl);
    const rotated = await h.forward(post("/api/bff/api/v1/things/", { a: 1 }, { "x-ce-csrf": "1", cookie: `__Host-ce_at=${token({ exp: NOW })}; __Host-ce_rt=r1`, "if-match": '"3"' }), ["api", "v1", "things", ""]);
    expect(rotated.status).toBe(201);
    expect(rotated.headers.getSetCookie()).toHaveLength(2);
    expect(f.calls[0]?.headers.get("if-match")).toBe('"3"');
    const unauth = await h.forward(new Request("http://web.test/api/bff/api/v1/gone/", { headers: { cookie: `__Host-ce_at=${fresh}; __Host-ce_rt=r1` } }), ["api", "v1", "gone"]);
    expect(unauth.headers.getSetCookie().every((c) => c.includes("Max-Age=0"))).toBe(true);
    const empty = await h.forward(new Request("http://web.test/api/bff/api/v1/x/", { method: "DELETE", headers: { "x-ce-csrf": "1" } }), ["api", "v1", "x"]);
    expect(empty.status).toBe(204);
    const dead = handlers(gateway({ refresh: async () => { throw new Error("x"); } }), (async () => { throw new TypeError("down"); }) as typeof fetch);
    const r = await dead.forward(new Request("http://web.test/api/bff/api/health/ready/", { headers: { cookie: "__Host-ce_rt=r1" } }), ["api", "health", "ready"]);
    expect(r.status).toBe(502);
    expect(r.headers.getSetCookie()[0]).toContain("Max-Age=0");
  });
});

describe("browser and Django session gateways", () => {
  it("BffSessionGateway posts with the CSRF header and maps errors", async () => {
    const f = fakeFetch({
      "POST /api/session/login": [200, { kind: "signed_in", user }],
      "POST /api/session/mfa": [400, { errors: [{ code: "INVALID_MFA_CODE", message: "bad", field: "code" }] }],
      "POST /api/session/mfa/resend": [200, { ok: true }],
      "POST /api/session/logout": [200, { ok: true }],
    });
    const g = new BffSessionGateway("http://web.test/api/session", f.impl);
    expect(await g.login("a", "b")).toEqual({ kind: "signed_in", user });
    expect(f.calls[0]?.headers.get("x-ce-csrf")).toBe("1");
    await expect(g.verifyMfa("c", "1")).rejects.toMatchObject({ code: "INVALID_MFA_CODE" });
    await g.resendMfa("c");
    await g.logout();
    const down = new BffSessionGateway("http://web.test/api/session", (async () => { throw new TypeError("offline"); }) as typeof fetch);
    await expect(down.logout()).rejects.toMatchObject({ kind: "network" });
  });

  it("DjangoAuthGateway reads token pairs and the MFA answer", async () => {
    const f = fakeFetch({
      "POST /api/v1/auth/login/": (req) => [200, { data: req.headers.get("x-test") ? {} : { mfa_required: true, challenge: "ch", method: "email" } }],
      "POST /api/v1/auth/mfa/challenge/verify/": [200, { data: { access: fresh, refresh: "r", user: { id: "u", email: "a@b.c", first_name: "A", last_name: "B", email_verified: true, preferred_language: "en", timezone: "UTC", mfa_enabled: true, mfa_method: "email", eula_accepted: true, date_joined: "d" } } }],
      "POST /api/v1/auth/mfa/challenge/resend/": [200, { data: {} }],
      "POST /api/v1/auth/refresh/": [200, { data: { access: fresh } }],
      "POST /api/v1/auth/logout/": [204, null],
    });
    const g = new DjangoAuthGateway(createApiClient({ baseUrl: "http://django", fetch: f.impl }), (t) => createApiClient({ baseUrl: "http://django", accessToken: t, fetch: f.impl }));
    expect(await g.login("a@b.c", "p")).toEqual({ kind: "mfa_required", challenge: "ch", method: "email" });
    const done = await g.verifyMfa("ch", "1");
    expect(done).toMatchObject({ kind: "tokens", tokens: { access: fresh, refresh: "r" }, user: { email: "a@b.c", preferredLanguage: "en" } });
    await g.resendMfa("ch");
    expect(await g.refresh("old")).toEqual({ access: fresh, refresh: "old" });
    await g.logout({ access: fresh, refresh: "r" });
    expect(f.calls.at(-1)?.headers.get("authorization")).toBe(`Bearer ${fresh}`);
  });
});

describe("secure session cookies (Sprint 18)", () => {
  it("prefixes secure cookies with __Host- and keeps plain names for local HTTP", async () => {
    const { cookieNames } = await import("@/infrastructure/session/cookies");
    expect(cookieNames(true)).toEqual({ access: "__Host-ce_at", refresh: "__Host-ce_rt" });
    expect(cookieNames(false)).toEqual({ access: "ce_at", refresh: "ce_rt" });
    const set = sessionCookies({ access: "a", refresh: "r" }, true);
    expect(set[0]).toMatch(/^__Host-ce_at=a; Path=\/; HttpOnly; SameSite=Lax; Secure$/);
    expect(clearSessionCookies(true)[1]).toMatch(/^__Host-ce_rt=; .*Max-Age=0/);
  });
  it("is secure by default outside development, unless set explicitly", async () => {
    const { analyticsId, secureCookiesFrom } = await import("@/di/config");
    expect(secureCookiesFrom({ NODE_ENV: "production" })).toBe(true);
    expect(secureCookiesFrom({ NODE_ENV: "test" })).toBe(true);
    expect(secureCookiesFrom({ NODE_ENV: "development" })).toBe(false);
    expect(secureCookiesFrom({ NODE_ENV: "production", SESSION_COOKIE_SECURE: "false" })).toBe(false);
    expect(secureCookiesFrom({ NODE_ENV: "development", SESSION_COOKIE_SECURE: " TRUE " })).toBe(true);
    expect(analyticsId({})).toBeNull();
    expect(analyticsId({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "" })).toBeNull();
    expect(analyticsId({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "UA-123" })).toBeNull();
    expect(analyticsId({ NEXT_PUBLIC_GA_MEASUREMENT_ID: " G-ABC123XYZ " })).toBe("G-ABC123XYZ");
  });
  it("reads the session from the __Host- cookies when secure", async () => {
    const h = createBffHandlers({ apiBaseUrl: "http://api", secureCookies: true, session: { signOut: async () => undefined } as never });
    expect(await h.sessionForNavigation("ce_rt=r1")).toMatchObject({ authenticated: false });
  });
});
