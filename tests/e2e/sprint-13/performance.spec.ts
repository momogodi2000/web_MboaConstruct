import { mkdirSync, writeFileSync } from "node:fs";
import { type Page } from "@playwright/test";
import { expect, ORG_SAWA, signIn, test } from "../support/fixtures";

/**
 * Sprint 13 (web part): performance budgets measured on the production build (`next start`)
 * against the mock API, in headless Chromium on the CI/dev machine, cold browser context per
 * test (no HTTP cache). Numbers are written to test-results/perf/<name>.json for the report.
 *
 * Budgets are deliberately those of a mid-range laptop on a local link; they guard regressions
 * (a heavy dependency in the initial bundle, an N^2 table) rather than field performance.
 */
const PROJECT_B = "aaaaaaaa-0000-4000-8000-000000000002";
const OUT = "test-results/perf";

interface Load {
  route: string;
  ttfbMs: number;
  domContentLoadedMs: number;
  loadMs: number;
  lcpMs: number | null;
  jsRequests: number;
  jsTransferKb: number;
  jsDecodedKb: number;
}

function record(name: string, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(data, null, 2));
  test.info().annotations.push({ type: "perf", description: `${name}: ${JSON.stringify(data)}` });
}

async function measure(page: Page, route: string, ready: () => Promise<void>): Promise<Load> {
  await page.goto(route);
  await ready();
  return page.evaluate(async (r) => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const lcp = await new Promise<number | null>((resolve) => {
      let last: number | null = null;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) last = e.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      setTimeout(() => resolve(last), 300);
    });
    const js = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((e) => e.name.endsWith(".js") || e.initiatorType === "script");
    const kb = (n: number) => Math.round((n / 1024) * 10) / 10;
    return {
      route: r,
      ttfbMs: Math.round(nav.responseStart - nav.startTime),
      domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
      loadMs: Math.round(nav.loadEventEnd - nav.startTime),
      lcpMs: lcp === null ? null : Math.round(lcp),
      jsRequests: js.length,
      jsTransferKb: kb(js.reduce((t, e) => t + e.encodedBodySize, 0)),
      jsDecodedKb: kb(js.reduce((t, e) => t + e.decodedBodySize, 0)),
    };
  }, route);
}

test.describe("Sprint 13 — web performance budgets", () => {
  test("initial load: public home and sign-in", async ({ page }) => {
    const home = await measure(page, "/fr", () => expect(page.getByRole("heading", { level: 1 })).toBeVisible());
    const login = await measure(page, "/fr/login", () => expect(page.getByRole("button", { name: /Se connecter/ })).toBeVisible());
    record("public", [home, login]);
    for (const m of [home, login]) {
      expect(m.lcpMs ?? 0).toBeLessThan(2500);
      expect(m.jsTransferKb).toBeLessThan(250);
    }
  });

  test("initial load: workspace dashboard and analytics pages (three.js only on the BIM page)", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    const ws = `/fr/workspace/${ORG_SAWA}`;
    const dash = await measure(page, ws, () => expect(page.getByRole("heading", { level: 1 })).toBeVisible());
    const exec = await measure(page, `${ws}/insights/executive`, () => expect(page.getByRole("table", { name: "Données de la courbe en S" })).toBeVisible());
    const bim = await measure(page, `${ws}/insights/bim`, () => expect(page.locator('[data-viewer-state="ready"], [data-viewer-state="unsupported"]')).toBeAttached());
    record("workspace", [dash, exec, bim]);
    expect(dash.lcpMs ?? 0).toBeLessThan(2500);
    expect(dash.jsTransferKb).toBeLessThan(260);
    expect(exec.jsTransferKb).toBeLessThan(260);
    // three.js (~180 KB gzip) is code-split: only the BIM page pays for it.
    expect(bim.jsTransferKb - exec.jsTransferKb).toBeGreaterThan(100);
  });

  test("500-task schedule: first rows, page size 100 (API maximum), every task reached", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    const t0 = Date.now();
    await page.goto(`/fr/workspace/${ORG_SAWA}/operations/tasks?project=${PROJECT_B}`);
    const table = page.getByRole("table", { name: "Tâches" });
    await expect(table.getByRole("row")).toHaveCount(26);
    const firstRowsMs = Date.now() - t0;
    const t1 = Date.now();
    await page.getByLabel("Lignes par page").selectOption("100");
    await expect(table.getByRole("row")).toHaveCount(101);
    const hundredMs = Date.now() - t1;
    const names = new Set<string>();
    const pageMs: number[] = [];
    for (let p = 1; p <= 5; p += 1) {
      if (p > 1) {
        const t = Date.now();
        await page.getByRole("navigation", { name: "Page" }).getByRole("button", { name: "Suivant" }).click();
        await expect(page.getByText(`Page ${p}`)).toBeVisible();
        await expect(table.getByRole("row")).toHaveCount(101);
        pageMs.push(Date.now() - t);
      }
      for (const n of await table.getByRole("rowheader").allTextContents()) names.add(n);
    }
    await expect(page.getByRole("navigation", { name: "Page" }).getByRole("button", { name: "Suivant" })).toBeDisabled();
    const domNodes = await page.evaluate(() => document.getElementsByTagName("*").length);
    record("tasks-500", { firstRowsMs, pageSize100Ms: hundredMs, pageChangeMs: pageMs, distinctTasksSeen: names.size, domNodesAt100Rows: domNodes });
    expect(names.size).toBeGreaterThanOrEqual(500);
    expect(firstRowsMs).toBeLessThan(5000);
    expect(hundredMs).toBeLessThan(2000);
    for (const ms of pageMs) expect(ms).toBeLessThan(2000);
  });
});
