/** Session cookie names and attributes (WEB_CLEAN_ARCHITECTURE §3.2: httpOnly, SameSite=Lax). */
export const ACCESS_COOKIE = "ce_at";
export const REFRESH_COOKIE = "ce_rt";

/**
 * Secure cookies carry the `__Host-` prefix: the browser then refuses them without Secure,
 * with a Domain attribute or with a Path other than "/", so a sibling sub-domain cannot plant
 * or shadow a session (Sprint 18). Plain names are kept only for local HTTP development.
 */
export const cookieNames = (secure: boolean) =>
  secure ? { access: `__Host-${ACCESS_COOKIE}`, refresh: `__Host-${REFRESH_COOKIE}` } : { access: ACCESS_COOKIE, refresh: REFRESH_COOKIE };

/** Custom header required on unsafe BFF calls: a cross-site form or image cannot send it. */
export const CSRF_HEADER = "x-ce-csrf";
export const CSRF_VALUE = "1";

export interface CookieSpec {
  readonly name: string;
  readonly value: string;
  readonly secure: boolean;
  /** Seconds; undefined makes a browser-session cookie; 0 deletes it. */
  readonly maxAge?: number;
}

export function serializeCookie(c: CookieSpec): string {
  const parts = [`${c.name}=${encodeURIComponent(c.value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (c.secure) parts.push("Secure");
  if (c.maxAge !== undefined) parts.push(`Max-Age=${c.maxAge}`);
  return parts.join("; ");
}

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export const sessionCookies = (tokens: { access: string; refresh: string }, secure: boolean): string[] => [
  serializeCookie({ name: cookieNames(secure).access, value: tokens.access, secure }),
  serializeCookie({ name: cookieNames(secure).refresh, value: tokens.refresh, secure }),
];

export const clearSessionCookies = (secure: boolean): string[] => [
  serializeCookie({ name: cookieNames(secure).access, value: "", secure, maxAge: 0 }),
  serializeCookie({ name: cookieNames(secure).refresh, value: "", secure, maxAge: 0 }),
];
