import { expect, expectAccessible, GA_ID, signIn, test } from "../support/fixtures";

const PUBLIC = ["/fr", "/fr/solutions", "/fr/solutions/projects", "/fr/pricing", "/fr/compare", "/fr/documentation", "/fr/support", "/fr/changelog", "/fr/trust", "/fr/status", "/fr/downloads", "/fr/features", "/fr/legal"];

test.describe("Sprint 18 — SEO", () => {
  test("robots.txt keeps crawlers out of private areas and points to the sitemap", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const body = await res.text();
    for (const p of ["/api/", "/fr/workspace", "/en/account", "/fr/admin", "/fr/super-admin"]) expect(body).toContain(`Disallow: ${p}`);
    expect(body).toMatch(/Sitemap: http:\/\/localhost:\d+\/sitemap\.xml/);
  });

  test("sitemap lists every public page in fr and en with x-default alternates", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const xml = await res.text();
    expect(xml).toContain("<urlset");
    for (const p of ["/fr/pricing", "/en/pricing", "/fr/solutions/bim", "/en/trust"]) expect(xml).toContain(`${p}</loc>`);
    expect(xml).toMatch(/hreflang="x-default" href="http:\/\/localhost:\d+\/fr\/pricing"/);
    expect(xml).not.toContain("/workspace");
    expect(xml).not.toContain("/offline");
  });

  test("each public page has a unique title, a description, a canonical URL and hreflang", async ({ page }) => {
    const titles = new Set<string>();
    for (const path of PUBLIC) {
      await page.goto(path);
      const title = await page.title();
      expect(title, path).not.toBe("");
      titles.add(title);
      await expect(page.locator('meta[name="description"]'), path).toHaveAttribute("content", /.{40,}/);
      await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute("href", new RegExp(`${path}$`));
      await expect(page.locator('link[rel="alternate"][hreflang="en"]'), path).toHaveAttribute("href", new RegExp(`${path.replace("/fr", "/en")}$`));
      await expect(page.locator('link[rel="alternate"][hreflang="x-default"]'), path).toHaveAttribute("href", new RegExp(`${path}$`));
      await expect(page.locator('meta[property="og:image"]'), path).toHaveAttribute("content", /\/fr\/opengraph-image/);
      await expect(page.locator('meta[name="twitter:card"]'), path).toHaveAttribute("content", "summary_large_image");
      await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /index, follow/);
    }
    expect(titles.size).toBe(PUBLIC.length);
  });

  test("structured data: Organization and SoftwareApplication with catalog offers, FAQ and breadcrumbs", async ({ page }) => {
    const ld = async () => (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((t) => [JSON.parse(t)].flat()) as Record<string, unknown>[];
    await page.goto("/fr");
    const home = await ld();
    const org = home.find((x) => x["@type"] === "Organization");
    expect(org).toMatchObject({ "@context": "https://schema.org", name: "ConstructEase (mock)" });
    const app = home.find((x) => x["@type"] === "SoftwareApplication") as { offers: { name: string; price: string; priceCurrency: string }[] };
    expect(app.offers.map((o) => o.name)).toEqual(expect.arrayContaining(["Essentiel", "Professionnel"]));
    expect(app.offers.find((o) => o.name === "Professionnel")).toMatchObject({ price: "75000.00", priceCurrency: "XAF" });
    expect(app.offers.some((o) => o.name === "Entreprise")).toBe(false);
    await page.goto("/fr/pricing");
    const pricing = await ld();
    const faq = pricing.find((x) => x["@type"] === "FAQPage") as { mainEntity: { name: string }[] };
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(4);
    expect(pricing.find((x) => x["@type"] === "BreadcrumbList")).toBeTruthy();
    await page.goto("/en/solutions/bim");
    const crumbs = (await ld()).find((x) => x["@type"] === "BreadcrumbList") as { itemListElement: { name: string }[] };
    expect(crumbs.itemListElement.map((i) => i.name)).toEqual(["ConstructEase Pro", "Solutions", "BIM Viewer"]);
  });

  test("social image renders for each locale", async ({ request }) => {
    for (const l of ["fr", "en"]) {
      const res = await request.get(`/${l}/opengraph-image`);
      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("image/png");
    }
  });

  test("private areas are never indexed", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    for (const path of ["/fr/account", "/fr/workspace"]) {
      const res = await page.goto(path);
      expect(res?.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
      await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/);
    }
  });
});

test.describe("Sprint 18 — new public pages", () => {
  test("solutions and a module tour, with features from the public catalog", async ({ page }) => {
    await page.goto("/fr/solutions");
    await expect(page.getByRole("heading", { level: 1, name: "Solutions" })).toBeVisible();
    await page.getByRole("link", { name: "Gestion de chantier et QHSE" }).click();
    await expect(page).toHaveURL(/\/fr\/solutions\/field$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Gestion de chantier et QHSE");
    await expect(page.getByRole("heading", { name: "Visite guidée" })).toBeVisible();
    await expectAccessible(page, "module tour");
    const res = await page.goto("/fr/solutions/unknown");
    expect(res?.status()).toBe(404);
  });

  test("pricing country selector shows only catalog prices (XOF not published → stated, not converted)", async ({ page }) => {
    await page.goto("/fr/pricing");
    const pro = page.locator('[data-plan="PLAN_PROFESSIONNEL"]');
    // innerText: only the displayed price variant counts.
    await expect(pro).toContainText(/75\s000/, { useInnerText: true });
    await expect(pro).not.toContainText("Prix non publié", { useInnerText: true });
    await page.getByLabel("Pays de facturation").selectOption("SN");
    await expect(pro).toContainText("Prix non publié dans cette devise", { useInnerText: true });
    await expect(pro).not.toContainText(/75\s000/, { useInnerText: true });
    await expect(page.getByText(/Prix affichés en XOF/)).toBeVisible();
    await page.getByLabel("Pays de facturation").selectOption("GA");
    await expect(pro).toContainText(/75\s000/, { useInnerText: true });
    await page.getByText("Existe-t-il une offre gratuite ?").click();
    await expect(page.getByText("Oui : l'offre Découverte ne coûte rien.", { exact: false })).toBeVisible();
    await expectAccessible(page, "pricing with FAQ");
  });

  test("comparison and ROI worksheet restate the visitor's own figures", async ({ page }) => {
    await page.goto("/fr/compare");
    await expect(page.getByRole("table", { name: /Outils habituels et ConstructEase Pro/ })).toBeVisible();
    await page.getByLabel("Nombre d'utilisateurs").fill("5");
    await page.getByLabel(/Heures gagnées par personne/).fill("2");
    await page.getByLabel("Coût horaire chargé d'une personne").fill("2000");
    await page.getByLabel("Prix mensuel de l'offre envisagée").fill("75000");
    // 5 × 2 × 52/12 = 43.3 h; × 2000 = 86 667 XAF; minus 75 000 = 11 667 XAF.
    await expect(page.getByText("43,3")).toBeVisible();
    await expect(page.getByText(/86\s667\sXAF/)).toBeVisible();
    await expect(page.getByText(/11\s667\sXAF/)).toBeVisible();
    await expectAccessible(page, "compare");
  });

  test("documentation, support, changelog, trust and status pages", async ({ page }) => {
    await page.goto("/en/documentation");
    await expect(page.getByRole("heading", { name: "Install the desktop application" })).toBeVisible();
    await expectAccessible(page, "documentation");
    await page.goto("/fr/support");
    await expect(page.getByRole("main").getByRole("link", { name: /support@/ })).toBeVisible();
    await expect(page.getByText(/ne vous demandera jamais votre mot de passe/)).toBeVisible();
    await expectAccessible(page, "support");
    await page.goto("/fr/changelog");
    await expect(page.getByText("Version 1.4.2")).toBeVisible();
    await expect(page.getByText("Version en service : 1.0.0")).toBeVisible();
    await expectAccessible(page, "changelog");
    await page.goto("/fr/trust");
    await expect(page.getByText(/ne revendique à ce jour aucune certification/)).toBeVisible();
    await expectAccessible(page, "trust");
    await page.goto("/fr/status");
    await expect(page.getByText("Tous les services sont opérationnels")).toBeVisible();
    await expect(page.getByText("Services en ligne")).toBeVisible();
    // Internal check names are never published.
    await expect(page.locator("main")).not.toContainText(/database|cache|Base de données/i);
  });
});

test.describe("Sprint 18 — security headers", () => {
  test("HSTS, COOP, CORP and a CSP that admits GA hosts on public pages only", async ({ page }) => {
    const res = await page.goto("/fr");
    const h = res!.headers();
    expect(h["strict-transport-security"]).toBe("max-age=63072000; includeSubDomains");
    expect(h["cross-origin-opener-policy"]).toBe("same-origin");
    expect(h["cross-origin-resource-policy"]).toBe("same-origin");
    expect(h["content-security-policy"]).toContain("https://*.googletagmanager.com");
    expect(h["content-security-policy"]).toContain("manifest-src 'self'");
    // Plain-HTTP test server: no upgrade-insecure-requests (it is added when the site URL is https).
    expect(h["content-security-policy"]).not.toContain("upgrade-insecure-requests");
    await signIn(page, "cp@demo.cm");
    const ws = await page.goto("/fr/account");
    expect(ws!.headers()["content-security-policy"]).not.toContain("google");
  });

  test("session cookies stay httpOnly and the analytics ID is the configured one", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    const cookies = await page.context().cookies();
    for (const c of cookies.filter((x) => x.name.endsWith("ce_at") || x.name.endsWith("ce_rt"))) expect(c.httpOnly).toBe(true);
    expect(GA_ID).toMatch(/^G-/);
  });
});
