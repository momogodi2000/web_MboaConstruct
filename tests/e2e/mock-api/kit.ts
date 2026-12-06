/**
 * Mock Django API kit for the e2e suite: envelope helpers, JWT-shaped test tokens and the route
 * table type. Runs under Node 24 type stripping (no enums, no namespaces, explicit .ts imports).
 */
import { type IncomingMessage } from "node:http";
import { type World } from "./world.ts";

export interface Reply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface Ctx {
  method: string;
  path: string;
  query: URLSearchParams;
  params: Record<string, string>;
  body: Record<string, unknown>;
  headers: IncomingMessage["headers"];
  /** The signed-in session (null for anonymous calls). */
  session: Session | null;
}

export interface Session {
  sid: string;
  email: string;
  world: World;
}

export type Handler = (ctx: Ctx) => Reply | Promise<Reply>;

export interface Route {
  method: string;
  pattern: RegExp;
  auth: boolean;
  handler: Handler;
}

/** `/api/v1/things/{id}/` → regex with named groups. */
export function route(method: string, path: string, handler: Handler, auth = true): Route {
  const source = path.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\\?\{(\w+)\\?\}/g, "(?<$1>[^/]+)").replace(/\{(\w+)\}/g, "(?<$1>[^/]+)");
  return { method, pattern: new RegExp(`^${source}$`), auth, handler };
}

export const ok = (data: unknown, status = 200): Reply => ({ status, body: { data } });
export const noContent = (): Reply => ({ status: 204 });

export function page<T>(items: readonly T[], query: URLSearchParams): Reply {
  // DRF pagination as in apps/core/api/pagination.py: default 20, max_page_size 100.
  const size = Math.min(Number(query.get("page_size") ?? 20) || 20, 100);
  const n = Number(query.get("page") ?? 1) || 1;
  const slice = items.slice((n - 1) * size, n * size);
  const next = n * size < items.length ? `?page=${n + 1}` : null;
  const previous = n > 1 ? `?page=${n - 1}` : null;
  return { status: 200, body: { data: slice, pagination: { count: items.length, next, previous, page: n, page_size: size } } };
}

export const err = (status: number, code: string, message: string, field: string | null = null): Reply => ({
  status,
  body: { errors: [{ code, message, field }] },
});

export const fieldErrors = (errors: Record<string, string>): Reply => ({
  status: 400,
  body: { errors: Object.entries(errors).map(([field, message]) => ({ code: "INVALID", message, field })) },
});

/** Entitlement denial as the backend renders it (reason code + decision bookkeeping entries). */
export function denied(reason: string, message: string, status = 403, extra: Record<string, string> = {}): Reply {
  return {
    status,
    body: {
      errors: [
        { code: reason, message, field: null },
        { code: "PERMISSION_DENIED", message: reason, field: "code" },
        ...Object.entries(extra).map(([field, message]) => ({ code: "INFO", message, field })),
      ],
    },
  };
}

export function versionConflict(current: number): Reply {
  return {
    status: 409,
    body: {
      errors: [
        { code: "VERSION_CONFLICT", message: "This record was modified by someone else.", field: null },
        { code: "VERSION_CONFLICT", message: String(current), field: "current_version" },
      ],
    },
  };
}

const b64url = (s: string) => Buffer.from(s).toString("base64url");

/** Unsigned JWT-shaped token: the web only reads exp/srf, the mock maps sid → session. */
export function makeAccessToken(sid: string, userId: string, ttlSeconds: number): string {
  const now = Math.floor(Date.now() / 1000);
  return `${b64url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64url(JSON.stringify({ token_type: "access", user_id: userId, sid, srf: "WEB", iat: now, exp: now + ttlSeconds }))}.mock`;
}

export function readSid(token: string): string | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { sid?: string; exp?: number };
    if (!claims.sid || !claims.exp || claims.exp * 1000 < Date.now()) return null;
    return claims.sid;
  } catch {
    return null;
  }
}

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter += 1).toString(36)}`;
export const nowIso = () => new Date().toISOString();

/** A multipart body as the routes see it: text fields as strings, files as name, size and text. */
export async function formBody(form: FormData): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    out[key] = typeof value === "string" ? value : { name: value.name, size: value.size, type: value.type, text: await value.text() };
  }
  return out;
}
