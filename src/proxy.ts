import createIntlMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { bff } from "@/di/bff";
import { analyticsId, publicConfig } from "@/di/config";
import { routing } from "@/presentation/i18n/routing";

const intl = createIntlMiddleware(routing);
const PROTECTED = /^\/(fr|en)\/(account|workspace|admin|super-admin)(\/|$)/;

/** Google Analytics 4 hosts (Google's GA4 CSP guidance), allowed only on public pages with an ID. */
const GA = {
  script: "https://*.googletagmanager.com",
  img: "https://*.google-analytics.com https://*.googletagmanager.com",
  connect: "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
};

export function contentSecurityPolicy(nonce: string, opts: { analytics: boolean; https: boolean; dev: boolean }): string {
  const ga = (extra: string) => (opts.analytics ? ` ${extra}` : "");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opts.dev ? " 'unsafe-eval'" : ""}${ga(GA.script)}`,
    // React style props need inline styles; scripts stay nonce-only.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${ga(GA.img)}`,
    "font-src 'self'",
    `connect-src 'self'${ga(GA.connect)}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(opts.https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/**
 * Locale routing, nonce-based CSP, and the area guard. The guard only checks that a session
 * exists (and refreshes it before render); Django decides every authorization (no business
 * rules here, WEB_CLEAN_ARCHITECTURE §2).
 */
export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const { pathname, search } = request.nextUrl;
  // No analytics on authenticated areas: their CSP does not even allow the GA hosts.
  const csp = contentSecurityPolicy(nonce, {
    analytics: !!analyticsId() && !PROTECTED.test(pathname),
    https: publicConfig.siteUrl.startsWith("https://"),
    dev: process.env.NODE_ENV !== "production",
  });
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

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
  // Private areas are never indexed, whatever the page renders (belt and braces with metadata).
  if (PROTECTED.test(pathname)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  for (const c of setCookies) response.headers.append("set-cookie", c);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|logo.png|icons/|sw.js|manifest.webmanifest|robots.txt|sitemap.xml|opengraph-image|\.well-known/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
