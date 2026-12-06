import { sessionUseCases } from "@/application/session/use-cases";
import { createApiClient } from "@/infrastructure/api/client";
import { createBffHandlers, type BffHandlers } from "@/infrastructure/bff/handlers";
import { DjangoAuthGateway } from "@/infrastructure/session/django-auth-gateway";
import { serverConfig } from "./config";

let handlers: BffHandlers | null = null;

/** Composition root of the BFF route handlers and proxy.ts (server only). */
export function bff(): BffHandlers {
  if (handlers) return handlers;
  const { apiBaseUrl, secureCookies } = serverConfig();
  const api = createApiClient({ baseUrl: apiBaseUrl, headers: { "X-Client-Surface": "WEB" } });
  const withToken = (token: string) => createApiClient({ baseUrl: apiBaseUrl, accessToken: token, headers: { "X-Client-Surface": "WEB" } });
  handlers = createBffHandlers({
    apiBaseUrl,
    secureCookies,
    session: sessionUseCases(new DjangoAuthGateway(api, withToken)),
  });
  return handlers;
}
