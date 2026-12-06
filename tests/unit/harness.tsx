import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { type ReactElement, type ReactNode } from "react";
import { vi } from "vitest";
import { buildContainer, type Container } from "@/di/container";
import { createApiClient } from "@/infrastructure/api/client";
import { toWorkspaceContext } from "@/infrastructure/repositories/workspace-repository";
import { WorkspaceProvider } from "@/presentation/workspace/workspace-context";
import en from "@/shared/i18n/messages/en.json";
import fr from "@/shared/i18n/messages/fr.json";
import { context } from "../e2e/mock-api/routes/core.ts";
import { seed, type World } from "../e2e/mock-api/world.ts";
import { mockFetch } from "./mock-fetch";

export const ORG_SAWA = "11111111-1111-4111-8111-111111111111";

type G = typeof globalThis & { __ceContainer?: unknown; __ceRouter?: unknown; __cePathname?: string; __ceSearch?: string };

export interface Harness {
  container: Container;
  router: { push: ReturnType<typeof vi.fn>; replace: ReturnType<typeof vi.fn>; refresh: ReturnType<typeof vi.fn>; back: ReturnType<typeof vi.fn> };
  calls: ReturnType<typeof mockFetch>["calls"];
  world: World;
  email: string;
}

/** Real use cases + repositories against the mock route table, signed in as `email`. */
export function setup(opts: { email?: string; world?: World; search?: string; pathname?: string; override?: Partial<Container> } = {}): Harness {
  const f = mockFetch(opts.email ?? "cp@demo.cm", opts.world ?? seed());
  const container = { ...buildContainer(createApiClient({ baseUrl: "http://api", fetch: f.impl })), ...opts.override } as Container;
  const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() };
  const g = globalThis as G;
  g.__ceContainer = container;
  g.__ceRouter = router;
  g.__ceSearch = opts.search ?? "";
  g.__cePathname = opts.pathname ?? "/";
  return { container, router, calls: f.calls, world: f.world, email: opts.email ?? "cp@demo.cm" };
}

export function Providers({ children, locale = "fr" }: { children: ReactNode; locale?: "fr" | "en" }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : fr} timeZone="Africa/Douala">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

export function renderUI(ui: ReactElement, locale: "fr" | "en" = "fr") {
  return render(<Providers locale={locale}>{ui}</Providers>);
}

/** Renders inside a WorkspaceProvider fed with the mock context of the harness user. */
export function renderInWorkspace(ui: ReactElement, h: Harness, orgId = ORG_SAWA) {
  const reply = context({ sid: "unit", email: h.email, world: h.world }, orgId);
  const ctx = toWorkspaceContext((reply.body as { data: Record<string, unknown> }).data);
  return render(
    <Providers>
      <WorkspaceProvider orgId={orgId} initial={ctx}>
        {ui}
      </WorkspaceProvider>
    </Providers>,
  );
}
