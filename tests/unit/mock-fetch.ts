/**
 * A fetch double backed by the e2e mock API route table, so repository mappers are tested
 * against the same payloads the Playwright suite uses.
 */
import { type Ctx, type Session } from "../e2e/mock-api/kit.ts";
import { allRoutes } from "../e2e/mock-api/routes/index.ts";
import { seed, type World } from "../e2e/mock-api/world.ts";

export function mockFetch(email = "cp@demo.cm", world: World = seed()) {
  const session: Session = { sid: "unit", email, world };
  const calls: { method: string; path: string; search: string; body: Record<string, unknown>; headers: Headers }[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(req.url);
    const text = req.method === "GET" ? "" : await req.text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    calls.push({ method: req.method, path: url.pathname, search: url.search, body, headers: req.headers });
    for (const r of allRoutes) {
      if (r.method !== req.method) continue;
      const m = r.pattern.exec(url.pathname);
      if (!m) continue;
      const ctx: Ctx = { method: req.method, path: url.pathname, query: url.searchParams, params: { ...(m.groups ?? {}) }, body, headers: Object.fromEntries(req.headers), session };
      const reply = await r.handler(ctx);
      return new Response(reply.status === 204 || reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status, headers: { "content-type": "application/json", ...reply.headers } });
    }
    return new Response(JSON.stringify({ errors: [{ code: "NOT_FOUND", message: `no mock for ${req.method} ${url.pathname}`, field: null }] }), { status: 404, headers: { "content-type": "application/json" } });
  };
  return { impl: impl as typeof fetch, calls, world, session };
}
