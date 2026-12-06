import { type SessionUseCases } from "@/application/session/use-cases";
import { type TokenLoginResult } from "@/application/session/tokens";
import { DomainError, isDomainError } from "@/domain/shared/errors";
import { clearSessionCookies, cookieNames, CSRF_HEADER, CSRF_VALUE, parseCookies, sessionCookies } from "../session/cookies";

export interface BffConfig {
  /** Django origin, e.g. http://localhost:8000 (server-only). */
  readonly apiBaseUrl: string;
  readonly secureCookies: boolean;
  readonly session: SessionUseCases;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
}

/** Only these Django prefixes can be reached through the BFF. */
const ALLOWED_PREFIXES = ["api/v1/", "api/health/"];
const FORWARDED_REQUEST_HEADERS = ["content-type", "if-match", "idempotency-key", "accept-language", "accept"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "content-disposition", "etag", "cache-control", "retry-after"];
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const json = (status: number, body: unknown, setCookies: string[] = []): Response => {
  const headers = new Headers({ "content-type": "application/json", "cache-control": "no-store" });
  for (const c of setCookies) headers.append("set-cookie", c);
  return new Response(JSON.stringify(body), { status, headers });
};

const envelope = (e: DomainError) => ({
  errors: e.fieldErrors.length ? e.fieldErrors : [{ code: e.code, message: e.message, field: null }],
});

/** Rejects cross-site unsafe requests: custom header plus same-origin check when Origin is sent. */
export function csrfViolation(req: Request): boolean {
  if (!UNSAFE.has(req.method)) return false;
  if (req.headers.get(CSRF_HEADER) !== CSRF_VALUE) return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(req.url).host;
  } catch {
    return true;
  }
}

const forbidden = () => json(403, { errors: [{ code: "CSRF_FAILED", message: "Cross-site request refused.", field: null }] });

function errorResponse(e: unknown): Response {
  if (isDomainError(e)) return json(e.status || 500, envelope(e));
  return json(502, { errors: [{ code: "BAD_GATEWAY", message: "The API could not be reached.", field: null }] });
}

export function createBffHandlers(cfg: BffConfig) {
  const fetchImpl = cfg.fetchImpl ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const now = cfg.now ?? (() => Math.floor(Date.now() / 1000));
  const { access: ACCESS_COOKIE, refresh: REFRESH_COOKIE } = cookieNames(cfg.secureCookies);

  function outcome(result: TokenLoginResult): Response {
    if (result.kind === "mfa_required") {
      return json(200, { kind: "mfa_required", challenge: result.challenge, method: result.method });
    }
    return json(200, { kind: "signed_in", user: result.user }, sessionCookies(result.tokens, cfg.secureCookies));
  }

  async function readJson(req: Request): Promise<Record<string, string>> {
    try {
      const body = (await req.json()) as unknown;
      return body && typeof body === "object" ? (body as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  return {
    async login(req: Request): Promise<Response> {
      if (csrfViolation(req)) return forbidden();
      const body = await readJson(req);
      try {
        return outcome(await cfg.session.signIn(body.email ?? "", body.password ?? ""));
      } catch (e) {
        return errorResponse(e);
      }
    },

    async verifyMfa(req: Request): Promise<Response> {
      if (csrfViolation(req)) return forbidden();
      const body = await readJson(req);
      try {
        return outcome(await cfg.session.completeMfa(body.challenge ?? "", body.code ?? ""));
      } catch (e) {
        return errorResponse(e);
      }
    },

    async resendMfa(req: Request): Promise<Response> {
      if (csrfViolation(req)) return forbidden();
      const body = await readJson(req);
      try {
        await cfg.session.resendMfa(body.challenge ?? "");
        return json(200, { ok: true });
      } catch (e) {
        return errorResponse(e);
      }
    },

    async logout(req: Request): Promise<Response> {
      if (csrfViolation(req)) return forbidden();
      const cookies = parseCookies(req.headers.get("cookie"));
      await cfg.session.signOut({ access: cookies[ACCESS_COOKIE], refresh: cookies[REFRESH_COOKIE] });
      return json(200, { ok: true }, clearSessionCookies(cfg.secureCookies));
    },

    /**
     * Used by proxy.ts before a protected page renders: server components cannot set cookies,
     * so an access token close to expiry is refreshed here and passed on to the render.
     */
    async sessionForNavigation(cookieHeader: string | null): Promise<{ authenticated: boolean; setCookies: string[]; cookieHeader: string }> {
      const cookies = parseCookies(cookieHeader);
      if (!cookies[REFRESH_COOKIE]) return { authenticated: false, setCookies: [], cookieHeader: cookieHeader ?? "" };
      const fresh = await cfg.session.ensureFresh({ access: cookies[ACCESS_COOKIE], refresh: cookies[REFRESH_COOKIE] }, now());
      if (fresh === null) return { authenticated: false, setCookies: clearSessionCookies(cfg.secureCookies), cookieHeader: "" };
      if (!fresh.rotated) return { authenticated: true, setCookies: [], cookieHeader: cookieHeader ?? "" };
      const merged = { ...cookies, [ACCESS_COOKIE]: fresh.tokens.access, [REFRESH_COOKIE]: fresh.tokens.refresh };
      return {
        authenticated: true,
        setCookies: sessionCookies(fresh.tokens, cfg.secureCookies),
        cookieHeader: Object.entries(merged).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; "),
      };
    },

    /**
     * Forwards /api/bff/<path> to Django with the user's access token (refreshed when close to
     * expiry). The browser never sees a token; Django still authorizes every call.
     */
    async forward(req: Request, pathSegments: readonly string[]): Promise<Response> {
      if (csrfViolation(req)) return forbidden();
      const path = pathSegments.map((s) => encodeURIComponent(s)).join("/");
      if (pathSegments.some((s) => s === ".." || s === ".") || !ALLOWED_PREFIXES.some((p) => `${path}/`.startsWith(p))) {
        return json(404, { errors: [{ code: "NOT_FOUND", message: "Unknown API path.", field: null }] });
      }
      const cookies = parseCookies(req.headers.get("cookie"));
      const setCookies: string[] = [];
      let access = cookies[ACCESS_COOKIE];
      if (cookies[REFRESH_COOKIE]) {
        const fresh = await cfg.session.ensureFresh({ access, refresh: cookies[REFRESH_COOKIE] }, now());
        if (fresh === null) {
          access = undefined;
          setCookies.push(...clearSessionCookies(cfg.secureCookies));
        } else {
          access = fresh.tokens.access;
          if (fresh.rotated) setCookies.push(...sessionCookies(fresh.tokens, cfg.secureCookies));
        }
      }
      const search = new URL(req.url).search;
      const trailing = path.endsWith("/") || path.endsWith(".svg") ? "" : "/";
      const target = `${cfg.apiBaseUrl.replace(/\/$/, "")}/${path}${trailing}${search}`;
      const headers = new Headers();
      for (const h of FORWARDED_REQUEST_HEADERS) {
        const v = req.headers.get(h);
        if (v) headers.set(h, v);
      }
      headers.set("X-Client-Surface", "WEB");
      if (access) headers.set("Authorization", `Bearer ${access}`);
      let upstream: Response;
      try {
        upstream = await fetchImpl(target, {
          method: req.method,
          headers,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(),
          redirect: "manual",
          cache: "no-store",
        });
      } catch {
        return json(502, { errors: [{ code: "BAD_GATEWAY", message: "The API could not be reached.", field: null }] }, setCookies);
      }
      const out = new Headers();
      for (const h of FORWARDED_RESPONSE_HEADERS) {
        const v = upstream.headers.get(h);
        if (v) out.set(h, v);
      }
      if (!out.has("cache-control")) out.set("cache-control", "no-store");
      for (const c of setCookies) out.append("set-cookie", c);
      if (upstream.status === 401 && access) for (const c of clearSessionCookies(cfg.secureCookies)) out.append("set-cookie", c);
      const body = upstream.status === 204 || upstream.status === 304 ? null : await upstream.arrayBuffer();
      return new Response(body, { status: upstream.status, headers: out });
    },
  };
}

export type BffHandlers = ReturnType<typeof createBffHandlers>;
