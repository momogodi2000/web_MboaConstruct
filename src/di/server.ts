import { cookies } from "next/headers";
import { createApiClient } from "@/infrastructure/api/client";
import { cookieNames } from "@/infrastructure/session/cookies";
import { buildContainer, type Container } from "./container";
import { serverConfig } from "./config";

/** Server composition root, per request: server components call Django with the user's token. */
export async function serverContainer(locale: string): Promise<Container> {
  const jar = await cookies();
  const token = jar.get(cookieNames(serverConfig().secureCookies).access)?.value ?? null;
  const api = createApiClient({
    baseUrl: serverConfig().apiBaseUrl,
    accessToken: token,
    locale,
    headers: { "X-Client-Surface": "WEB" },
  });
  return buildContainer(api);
}

/** True when a session cookie is present (proxy.ts already refreshed it if needed). */
export async function hasSession(): Promise<boolean> {
  const jar = await cookies();
  return !!jar.get(cookieNames(serverConfig().secureCookies).refresh)?.value;
}

/** Seconds the public catalog (plans, features, legal identity, releases) is cached by Next. */
export const PUBLIC_REVALIDATE_SECONDS = 300;

/**
 * Anonymous container for public pages: no token is sent, and GET answers are kept in Next's
 * data cache for PUBLIC_REVALIDATE_SECONDS (time-based revalidation), so a public page does not
 * wait for Django on every visit. Never use it for anything user-specific.
 */
export function publicContainer(locale: string): Container {
  const api = createApiClient({
    baseUrl: serverConfig().apiBaseUrl,
    locale,
    headers: { "X-Client-Surface": "WEB" },
    fetch: ((input: Request) => globalThis.fetch(input, { next: { revalidate: PUBLIC_REVALIDATE_SECONDS } } as RequestInit)) as typeof fetch,
  });
  return buildContainer(api);
}
