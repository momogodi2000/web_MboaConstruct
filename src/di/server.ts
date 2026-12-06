import { cookies } from "next/headers";
import { createApiClient } from "@/infrastructure/api/client";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/infrastructure/session/cookies";
import { buildContainer, type Container } from "./container";
import { serverConfig } from "./config";

/** Server composition root, per request: server components call Django with the user's token. */
export async function serverContainer(locale: string): Promise<Container> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value ?? null;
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
  return !!jar.get(REFRESH_COOKIE)?.value;
}
