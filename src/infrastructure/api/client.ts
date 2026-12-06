import createClient, { type Middleware } from "openapi-fetch";
import { DomainError } from "@/domain/shared/errors";
import { unwrapResponse } from "./envelope";
import { networkError, toDomainError } from "./errors";
import { recordFailure } from "./failures";
import { type paths } from "./schema.generated";

export type ApiClient = ReturnType<typeof createClient<paths>>;

export interface ApiClientOptions {
  /** Django origin on the server; the BFF prefix (/api/bff) in the browser. */
  readonly baseUrl: string;
  readonly accessToken?: string | null;
  readonly locale?: string;
  readonly fetch?: typeof fetch;
  /** Extra headers on every request (CSRF marker for the BFF). */
  readonly headers?: Record<string, string>;
  readonly desktopDownloadUrl?: string | null;
}

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const randomKey = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function createApiClient(options: ApiClientOptions): ApiClient {
  const client = createClient<paths>({
    baseUrl: options.baseUrl,
    fetch: options.fetch ?? ((input: Request) => globalThis.fetch(input)),
  });
  const middleware: Middleware = {
    onRequest({ request }) {
      if (options.accessToken) request.headers.set("Authorization", `Bearer ${options.accessToken}`);
      if (options.locale) request.headers.set("Accept-Language", options.locale);
      for (const [k, v] of Object.entries(options.headers ?? {})) request.headers.set(k, v);
      // Writes are idempotent on retry (WEB_CLEAN_ARCHITECTURE §3.3).
      if (UNSAFE.has(request.method) && !request.headers.has("Idempotency-Key")) {
        request.headers.set("Idempotency-Key", randomKey());
      }
      return request;
    },
    async onResponse({ response }) {
      return unwrapResponse(response);
    },
  };
  client.use(middleware);
  return client;
}

interface FetchResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

const pathOf = (url: string): string => {
  try {
    return new URL(url).pathname.replace(/^\/api\/bff/, "");
  } catch {
    return "";
  }
};

/** Awaits an openapi-fetch call and returns its data, or throws a DomainError. */
export async function call<T>(promise: Promise<FetchResult<T>>, desktopDownloadUrl: string | null = null): Promise<T> {
  let result: FetchResult<T>;
  try {
    result = await promise;
  } catch (cause) {
    if (cause instanceof DomainError) throw cause;
    throw networkError(cause);
  }
  if (!result.response.ok) {
    const error = toDomainError(result.response.status, result.error, desktopDownloadUrl);
    recordFailure({ status: error.status, code: error.code, path: pathOf(result.response.url) });
    throw error;
  }
  return result.data as T;
}

/** Same as call() for endpoints the contract leaves untyped ("No response body"). */
export async function callLoose(promise: Promise<FetchResult<unknown>>): Promise<Record<string, unknown>> {
  const data = await call(promise);
  return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
}
