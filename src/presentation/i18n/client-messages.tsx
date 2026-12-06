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
] as const;

export function pickMessages(messages: AbstractIntlMessages, namespaces: readonly string[]): AbstractIntlMessages {
  const out: AbstractIntlMessages = {};
  for (const ns of namespaces) if (ns in messages) out[ns] = messages[ns]!;
  return out;
}

/** Authenticated areas: the full catalog, inherited from the request configuration. */
export function AllClientMessages({ children }: { children: ReactNode }) {
  return <NextIntlClientProvider>{children}</NextIntlClientProvider>;
}
