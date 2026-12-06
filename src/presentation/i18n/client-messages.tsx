import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { type ReactNode } from "react";

/**
 * Namespaces the client components of the public site read (header, consent banner, auth
 * forms, pricing, ROI worksheet, error screens). The root layout sends only these to the
 * browser, so public pages do not carry the whole catalog of the application (Sprint 18,
 * Lighthouse: less inline RSC payload, less main-thread work).
 */
export const PUBLIC_CLIENT_NAMESPACES = [
  "meta",
  "common",
  "public",
  "shell",
  "auth",
  "validation",
  "denial",
  "errors",
  "notFound",
  "pwa",
  "offline",
  "consent",
  "pricing",
  "compare",
  // Sprint 19 help center: only the article vote and the public request form are client components.
  "help.article",
  "help.form",
] as const;

/** Copies the listed namespaces; a dotted entry ("help.form") copies only that sub-tree. */
export function pickMessages(messages: AbstractIntlMessages, namespaces: readonly string[]): AbstractIntlMessages {
  const out: AbstractIntlMessages = {};
  for (const ns of namespaces) {
    const [head, ...rest] = ns.split(".");
    let src: unknown = messages;
    let dst: AbstractIntlMessages = out;
    const path = [head!, ...rest];
    for (let i = 0; i < path.length; i += 1) {
      const key = path[i]!;
      if (typeof src !== "object" || src === null || !(key in src)) break;
      src = (src as AbstractIntlMessages)[key];
      if (i === path.length - 1) dst[key] = src as AbstractIntlMessages[string];
      else dst = (dst[key] ??= {}) as AbstractIntlMessages;
    }
  }
  return out;
}

/** Authenticated areas: the full catalog, inherited from the request configuration. */
export function AllClientMessages({ children }: { children: ReactNode }) {
  return <NextIntlClientProvider>{children}</NextIntlClientProvider>;
}
