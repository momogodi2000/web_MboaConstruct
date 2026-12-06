import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApiClient } from "@/infrastructure/api/client";
import { clearFailures, recentFailures, recordFailure } from "@/infrastructure/api/failures";
import { PLANNED_ENDPOINTS, planned } from "@/infrastructure/api/planned";
import { allRoutes } from "../../e2e/mock-api/routes/index.ts";
import { mockFetch } from "../mock-fetch";

const schema = readFileSync(resolve(__dirname, "../../../src/infrastructure/api/schema.generated.ts"), "utf8");

/** Operations the synced contract (backend develop) defines, as "METHOD /path/". */
function contractOperations(): Set<string> {
  const ops = new Set<string>();
  const block = /^ {4}"(\/[^"]+)": \{\n([\s\S]*?)^ {4}\};?$/gm;
  for (const m of schema.matchAll(block)) {
    for (const op of m[2]!.matchAll(/^ {8}(get|put|post|delete|patch): operations/gm)) ops.add(`${op[1]!.toUpperCase()} ${m[1]}`);
  }
  return ops;
}

describe("planned endpoints (not yet in the backend contract)", () => {
  it("none of them is in the synced contract — move it to the typed client once it is", () => {
    const ops = contractOperations();
    expect(ops.size).toBeGreaterThan(300);
    expect(ops.has("GET /api/v1/auth/me/")).toBe(true);
    expect(PLANNED_ENDPOINTS.filter((e) => ops.has(e))).toEqual([]);
  });

  it("every planned endpoint is served by the mock API in the planned shape", () => {
    for (const e of PLANNED_ENDPOINTS) {
      const [method, path] = e.split(" ") as [string, string];
      const sample = path.replace(/\{[^}]+\}/g, "x");
      expect(
        allRoutes.some((r) => r.method === method && r.pattern.test(sample)),
        e,
      ).toBe(true);
    }
  });

  it("goes through the same client: envelope, query clean-up and domain errors", async () => {
    const f = mockFetch("cp@demo.cm");
    const api = createApiClient({ baseUrl: "http://api", fetch: f.impl });
    const data = await planned(api, "GET /api/v1/support/knowledge-base/articles/", { query: { search: "", kind: "FAQ", category: undefined, page: 1 } });
    expect(f.calls.at(-1)?.path).toBe("/api/v1/support/knowledge-base/articles/");
    expect(data).toMatchObject({ count: expect.any(Number) });
    await expect(planned(api, "GET /api/v1/support/knowledge-base/articles/{slug}/", { path: { slug: "missing" } })).rejects.toMatchObject({ kind: "not_found" });
  });
});

describe("recent failures for diagnostics", () => {
  afterEach(() => clearFailures());

  it("keeps the last ten failures, status, code and path only", () => {
    for (let i = 0; i < 12; i += 1) recordFailure({ status: 500, code: `E${i}`, path: `/api/v1/x/${i}/` });
    const list = recentFailures();
    expect(list).toHaveLength(10);
    expect(list[0]?.code).toBe("E2");
    clearFailures();
    expect(recentFailures()).toEqual([]);
  });

  it("the API client records failed calls without the BFF prefix", async () => {
    const f = mockFetch("cp@demo.cm");
    // Browsers set Response.url; constructed responses do not, so the double sets it.
    const withUrl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await f.impl(input, init);
      Object.defineProperty(res, "url", { value: input instanceof Request ? input.url : String(input) });
      return res;
    }) as typeof fetch;
    const api = createApiClient({ baseUrl: "http://localhost/api/bff", fetch: withUrl });
    await expect(planned(api, "GET /api/v1/support/tickets/{id}/", { path: { id: "nope" } })).rejects.toMatchObject({ status: 404 });
    expect(recentFailures().at(-1)).toEqual({ status: 404, code: "NOT_FOUND", path: "/api/v1/support/tickets/nope/" });
  });
});
