import { expect, expectAccessible, GA_ID, signIn, test } from "../support/fixtures";

test.describe("Sprint 18 — installable PWA", () => {
  test.use({ serviceWorkers: "allow" });

  test("per-locale manifest with standard and maskable icons", async ({ request }) => {
    for (const l of ["fr", "en"]) {
      const res = await request.get(`/${l}/manifest.webmanifest`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/manifest+json");
      const m = (await res.json()) as { start_url: string; display: string; theme_color: string; background_color: string; lang: string; icons: { src: string; sizes: string; purpose: string }[] };
      expect(m).toMatchObject({ start_url: `/${l}`, display: "standalone", theme_color: "#05488c", background_color: "#052651", lang: l });
      for (const size of ["192x192", "512x512"]) {
        expect(m.icons.some((i) => i.sizes === size && i.purpose === "any")).toBe(true);
        expect(m.icons.some((i) => i.sizes === size && i.purpose === "maskable")).toBe(true);
      }
      for (const i of m.icons) {
        const icon = await request.get(i.src);
        expect(icon.status(), i.src).toBe(200);
        expect(icon.headers()["content-type"]).toBe("image/png");
      }
    }
    expect((await request.get("/icons/apple-touch-icon.png")).status()).toBe(200);
  });

  test("installable, offline fallback, and nothing private in the caches", async ({ page, context }) => {
    await page.goto("/fr");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/fr/manifest.webmanifest");
    // Wait until the worker controls the page (first visit: install + activate + claim).
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
    });
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = (await cdp.send("Page.getInstallabilityErrors")) as { installabilityErrors: { errorId: string }[] };
    // Playwright contexts are incognito-like; Chrome reports that as "in-incognito", which is the
    // test environment, not the app. Every other installability error fails the test.
    expect(installabilityErrors.filter((e) => e.errorId !== "in-incognito")).toEqual([]);

    // Visit private pages and the API, then inspect every cache entry.
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/account");
    await page.goto("/fr/workspace");
    await page.waitForURL(/\/fr\/workspace\/[0-9a-f-]+$/);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => fetch("/api/bff/api/v1/auth/me/").then((r) => r.status));
    const cached = await page.evaluate(async () => {
      const out: string[] = [];
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        for (const req of await c.keys()) out.push(new URL(req.url).pathname);
      }
      return out;
    });
    expect(cached).toContain("/fr/offline");
    expect(cached).toContain("/en/offline");
    for (const p of cached) expect(p, p).toMatch(/^(\/_next\/static\/|\/icons\/|\/(fr|en)\/offline$)/);

    // Offline: a page that cannot be reached shows the offline page of its language.
    await context.setOffline(true);
    await page.goto("/en/pricing").catch(() => undefined);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");
    await page.goto("/fr/workspace").catch(() => undefined);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vous êtes hors ligne");
    await context.setOffline(false);
    await expectAccessible(page, "offline page");
  });
});

test.describe("Sprint 18 — GA4 behind consent (Consent Mode v2)", () => {
  test.use({ consentPreset: "none" });

  const watchGa = async (page: import("@playwright/test").Page) => {
    const hits: string[] = [];
    await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
      hits.push(route.request().url());
      return route.fulfill({ status: 200, contentType: "text/javascript", body: "" });
    });
    return hits;
  };

  test("nothing loads before consent; reject keeps it that way", async ({ page }) => {
    const hits = await watchGa(page);
    await page.goto("/fr");
    const banner = page.getByRole("dialog", { name: "Mesure d'audience" });
    await expect(banner).toBeVisible();
    await expectAccessible(page, "consent banner");
    expect(hits).toEqual([]);
    await banner.getByRole("button", { name: "Tout refuser" }).click();
    await expect(banner).toBeHidden();
    await page.goto("/fr/pricing");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tarifs");
    await expect(page.getByRole("dialog", { name: "Mesure d'audience" })).toBeHidden();
    expect(hits).toEqual([]);
    expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe("undefined");
  });

  test("customize: analytics left unchecked loads nothing; the footer reopens the choice", async ({ page }) => {
    const hits = await watchGa(page);
    await page.goto("/fr");
    const banner = page.getByRole("dialog", { name: "Mesure d'audience" });
    await banner.getByRole("button", { name: "Personnaliser" }).click();
    await expect(banner.getByLabel("Mesure d'audience (Google Analytics 4)")).not.toBeChecked();
    await banner.getByRole("button", { name: "Enregistrer mes choix" }).click();
    await expect(banner).toBeHidden();
    expect(hits).toEqual([]);
    await page.getByRole("button", { name: "Gérer les traceurs" }).click();
    await expect(page.getByRole("dialog", { name: "Mesure d'audience" })).toBeVisible();
  });

  test("accept loads gtag with consent denied by default, and authenticated areas switch it off", async ({ page }) => {
    const hits = await watchGa(page);
    await page.goto("/fr");
    await page.getByRole("dialog", { name: "Mesure d'audience" }).getByRole("button", { name: "Tout accepter" }).click();
    await expect.poll(() => hits.length).toBeGreaterThan(0);
    expect(hits[0]).toContain(`/gtag/js?id=${GA_ID}`);
    const layer = await page.evaluate(() => JSON.stringify((window as unknown as { dataLayer: unknown[] }).dataLayer.map((a) => Array.from(a as ArrayLike<unknown>))));
    // Default first (all denied), then the update: analytics granted, ads still denied.
    expect(layer).toContain('["consent","default",{"ad_storage":"denied","ad_user_data":"denied","ad_personalization":"denied","analytics_storage":"denied"}]');
    expect(layer).toContain('["consent","update",{"ad_storage":"denied","ad_user_data":"denied","ad_personalization":"denied","analytics_storage":"granted"}]');
    expect(layer).toContain('"page_view"');
    // Signed in: the client-side move to the workspace disables GA entirely.
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr");
    await page.getByRole("link", { name: "Mon espace" }).click();
    await expect(page).toHaveURL(/\/fr\/workspace/);
    expect(await page.evaluate((id) => (window as unknown as Record<string, unknown>)[`ga-disable-${id}`], GA_ID)).toBe(true);
  });
});
