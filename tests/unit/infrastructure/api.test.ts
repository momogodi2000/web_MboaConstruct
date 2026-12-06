import { describe, expect, it } from "vitest";
import { call, callLoose, createApiClient } from "@/infrastructure/api/client";
import { unwrapEnvelope, unwrapResponse } from "@/infrastructure/api/envelope";
import { networkError, readErrors, toDomainError } from "@/infrastructure/api/errors";
import { fakeFetch } from "../fixtures";

describe("envelope", () => {
  it("unwraps data and lists with pagination", () => {
    expect(unwrapEnvelope({ data: { a: 1 } })).toEqual({ a: 1 });
    expect(unwrapEnvelope({ data: [1, 2], pagination: { count: 9, next: "n", previous: null } })).toEqual({ count: 9, next: "n", previous: null, results: [1, 2] });
    expect(unwrapEnvelope({ data: [1], pagination: {} })).toEqual({ count: 1, next: null, previous: null, results: [1] });
    expect(unwrapEnvelope([1])).toEqual([1]);
    expect(unwrapEnvelope(null)).toBeNull();
  });

  it("rewrites only successful JSON responses", async () => {
    const r = await unwrapResponse(new Response(JSON.stringify({ data: { x: 1 } }), { headers: { "content-type": "application/json", "content-length": "12" } }));
    expect(await r.json()).toEqual({ x: 1 });
    const err = new Response("{}", { status: 400, headers: { "content-type": "application/json" } });
    expect(await unwrapResponse(err)).toBe(err);
    const text = new Response("hi", { headers: { "content-type": "text/plain" } });
    expect(await unwrapResponse(text)).toBe(text);
    const broken = new Response("{oops", { headers: { "content-type": "application/json" } });
    expect(await unwrapResponse(broken)).toBe(broken);
    const empty = new Response("", { headers: { "content-type": "application/json" } });
    expect(await unwrapResponse(empty)).toBe(empty);
  });
});

describe("error mapping", () => {
  it("reads the error envelope and DRF detail", () => {
    expect(readErrors({ errors: [{ code: "bad", message: "m", field: "f" }] })).toEqual([{ code: "BAD", message: "m", field: "f" }]);
    expect(readErrors({ detail: "nope" })).toEqual([{ code: "ERROR", message: "nope", field: null }]);
    expect(readErrors("x")).toEqual([]);
  });

  it("maps entitlement denials, including the bookkeeping entry form", () => {
    const desktop = toDomainError(403, { errors: [{ code: "DESKTOP_EXCLUSIVE", message: "Use the desktop", field: null }] }, "/dl");
    expect(desktop).toMatchObject({ kind: "denied", denial: "desktop_exclusive", desktopDownloadUrl: "/dl", message: "Use the desktop" });
    const bookkeeping = toDomainError(403, { errors: [{ code: "PERMISSION_DENIED", message: "plan_upgrade_required", field: "code" }, { code: "X", message: "Upgrade", field: "message" }] });
    expect(bookkeeping).toMatchObject({ denial: "plan", code: "PLAN_UPGRADE_REQUIRED", message: "Upgrade" });
    const unavailable = toDomainError(503, { errors: [{ code: "FEATURE_UNAVAILABLE", message: "off", field: null }] });
    expect(unavailable).toMatchObject({ kind: "denied", denial: "unavailable", desktopDownloadUrl: null });
  });

  it("maps statuses and version conflicts", () => {
    expect(toDomainError(401, {}).kind).toBe("unauthenticated");
    expect(toDomainError(404, {}).kind).toBe("not_found");
    expect(toDomainError(428, {}).kind).toBe("precondition_required");
    expect(toDomainError(429, {}).kind).toBe("rate_limited");
    expect(toDomainError(500, {}).kind).toBe("server");
    expect(toDomainError(400, {}).message).toBe("HTTP 400");
    const conflict = toDomainError(409, { errors: [{ code: "VERSION_CONFLICT", message: "changed", field: null }, { code: "VERSION_CONFLICT", message: "7", field: "current_version" }] });
    expect(conflict).toMatchObject({ kind: "conflict", currentVersion: 7 });
    expect(conflict.fieldErrors).toHaveLength(1);
    const v = toDomainError(400, { errors: [{ code: "INVALID", message: "too short", field: "password" }] });
    expect(v.fieldMessages()).toEqual({ password: "too short" });
    expect(networkError(new Error("down"))).toMatchObject({ kind: "network", message: "down" });
    expect(networkError("x").message).toBe("Network error");
  });
});

describe("typed client", () => {
  it("adds auth, language, extra headers and idempotency keys; unwraps envelopes", async () => {
    const f = fakeFetch({ "GET /api/v1/auth/me/": [200, { data: { id: "u" } }], "POST /api/v1/auth/logout-all/": [200, { data: { ok: true } }] });
    const api = createApiClient({ baseUrl: "http://api", accessToken: "tok", locale: "en", headers: { "X-Client-Surface": "WEB" }, fetch: f.impl });
    expect(await call(api.GET("/api/v1/auth/me/"))).toEqual({ id: "u" });
    expect(await callLoose(api.POST("/api/v1/auth/logout-all/"))).toEqual({ ok: true });
    const [get, post] = f.calls;
    expect(get?.headers.get("authorization")).toBe("Bearer tok");
    expect(get?.headers.get("accept-language")).toBe("en");
    expect(get?.headers.get("x-client-surface")).toBe("WEB");
    expect(get?.headers.get("idempotency-key")).toBeNull();
    expect(post?.headers.get("idempotency-key")).toMatch(/.+/);
  });

  it("throws DomainErrors for HTTP and network failures", async () => {
    const f = fakeFetch({ "GET /api/v1/auth/me/": [401, { errors: [{ code: "NOT_AUTHENTICATED", message: "no", field: null }] }] });
    const api = createApiClient({ baseUrl: "http://api", fetch: f.impl });
    await expect(call(api.GET("/api/v1/auth/me/"))).rejects.toMatchObject({ kind: "unauthenticated" });
    const down = createApiClient({ baseUrl: "http://api", fetch: (async () => { throw new TypeError("fetch failed"); }) as typeof fetch });
    await expect(call(down.GET("/api/v1/auth/me/"))).rejects.toMatchObject({ kind: "network" });
    expect(await callLoose(Promise.resolve({ data: "text", response: new Response("") }))).toEqual({});
  });
});
