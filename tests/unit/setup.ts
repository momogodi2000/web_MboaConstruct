import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, vi } from "vitest";

/**
 * Presentation tests run the real use cases and repositories against the e2e mock route table
 * (see tests/unit/harness.tsx). Only the framework edges are replaced here: the container hook,
 * next-intl navigation and next/navigation search params.
 */
type G = typeof globalThis & {
  __ceContainer?: unknown;
  __ceRouter?: { push: ReturnType<typeof vi.fn>; replace: ReturnType<typeof vi.fn>; refresh: ReturnType<typeof vi.fn>; back: ReturnType<typeof vi.fn> };
  __cePathname?: string;
  __ceSearch?: string;
};
const g = globalThis as G;

// findBy*/waitFor default to 1 s, which a loaded machine (parallel gates) can exceed.
configure({ asyncUtilTimeout: 10_000 });

vi.mock("@/presentation/hooks/use-container", () => ({
  useContainer: () => g.__ceContainer,
}));

vi.mock("@/presentation/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string | { pathname: string }; children: ReactNode } & Record<string, unknown>) =>
    createElement("a", { href: typeof href === "string" ? href : href.pathname, ...rest }, children),
  useRouter: () => g.__ceRouter,
  usePathname: () => g.__cePathname ?? "/",
  redirect: vi.fn(),
  getPathname: ({ href }: { href: string }) => href,
}));

vi.mock("next/navigation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/navigation")>();
  return {
    ...actual,
    useSearchParams: () => new URLSearchParams(g.__ceSearch ?? ""),
    useRouter: () => g.__ceRouter,
    usePathname: () => g.__cePathname ?? "/",
  };
});

afterEach(() => {
  cleanup();
  g.__ceSearch = "";
  g.__cePathname = "/";
});
