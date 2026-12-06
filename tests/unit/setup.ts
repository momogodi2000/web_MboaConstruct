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

// jsdom's Blob/File lack text(), arrayBuffer() and stream(); browsers and Node have them. Filled in
// through FileReader so uploads (FormData with a File) reach the mock routes like in a browser.
const readAs = (blob: Blob, kind: "text" | "buffer") =>
  new Promise<string | ArrayBuffer>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string | ArrayBuffer);
    r.onerror = () => reject(r.error);
    if (kind === "text") r.readAsText(blob);
    else r.readAsArrayBuffer(blob);
  });
if (typeof Blob !== "undefined") {
  const proto = Blob.prototype as Blob & Record<string, unknown>;
  proto.text ??= function (this: Blob) {
    return readAs(this, "text") as Promise<string>;
  };
  proto.arrayBuffer ??= function (this: Blob) {
    return readAs(this, "buffer") as Promise<ArrayBuffer>;
  };
  proto.stream ??= function (this: Blob) {
    const read = () => this.arrayBuffer();
    return new ReadableStream<Uint8Array<ArrayBuffer>>({
      async start(controller) {
        controller.enqueue(new Uint8Array(await read()));
        controller.close();
      },
    });
  };
}

// Node's Request cannot read a jsdom FormData. Uploads keep the form on the request instead, and the
// mock fetch (tests/unit/mock-fetch.ts) hands its fields and files to the routes as a browser would.
const NodeRequest = globalThis.Request;
class TestRequest extends NodeRequest {
  readonly testForm?: FormData;
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    const form = init?.body instanceof FormData ? init.body : undefined;
    const headers = new Headers(init?.headers);
    if (form) headers.set("content-type", "multipart/form-data; boundary=unit-test");
    super(input, form ? { ...init, body: undefined, headers } : init);
    if (form) this.testForm = form;
  }
}
globalThis.Request = TestRequest as typeof Request;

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
