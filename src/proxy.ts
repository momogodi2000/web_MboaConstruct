import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { bff } from "@/di/bff";
import { routing } from "@/presentation/i18n/routing";

const intl = createIntlMiddleware(routing);
const PROTECTED = /^\/(fr|en)\/(account|workspace|admin|super-admin)(\/|$)/;

function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // React style props need inline styles; scripts stay nonce-only.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/**
 * Locale routing, nonce-based CSP, and the area guard. The guard only checks that a session
 * exists (and refreshes it before render); Django decides every authorization (no business
 * rules here, WEB_CLEAN_ARCHITECTURE §2).
 */
export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  const { pathname, search } = request.nextUrl;
  const setCookies: string[] = [];
  if (PROTECTED.test(pathname)) {
    const session = await bff().sessionForNavigation(request.headers.get("cookie"));
    if (!session.authenticated) {
      const locale = pathname.split("/")[1] || routing.defaultLocale;
      const url = new URL(`/${locale}/login`, request.url);
      url.searchParams.set("next", `${pathname}${search}`);
      const res = NextResponse.redirect(url);
      for (const c of session.setCookies) res.headers.append("set-cookie", c);
      return res;
    }
    setCookies.push(...session.setCookies);
    if (session.setCookies.length) headers.set("cookie", session.cookieHeader);
  }

  // next-intl forwards these request headers (nonce, CSP, refreshed cookies) to the render.
  const response = intl(new NextRequest(request.url, { headers, method: request.method }));
  response.headers.set("Content-Security-Policy", csp);
  for (const c of setCookies) response.headers.append("set-cookie", c);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|logo.png|sw.js|robots.txt|sitemap.xml).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
