"use client";
import { createApiClient } from "@/infrastructure/api/client";
import { CSRF_HEADER, CSRF_VALUE } from "@/infrastructure/session/cookies";
import { buildContainer, type Container } from "./container";
import { publicConfig } from "./config";

const containers = new Map<string, Container>();

/** Browser composition root: every call goes through the BFF (/api/bff), never to Django directly. */
export function clientContainer(locale: string): Container {
  const existing = containers.get(locale);
  if (existing) return existing;
  const api = createApiClient({
    baseUrl: typeof window === "undefined" ? "http://localhost/api/bff" : `${window.location.origin}/api/bff`,
    locale,
    headers: { [CSRF_HEADER]: CSRF_VALUE },
    desktopDownloadUrl: publicConfig.desktopDownloadUrl,
  });
  const c = buildContainer(api);
  containers.set(locale, c);
  return c;
}

export { recentFailures } from "@/infrastructure/api/failures";
