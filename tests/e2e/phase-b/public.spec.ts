import { expect, expectAccessible, test } from "../support/fixtures";

test.describe("Phase B — public website", () => {
  test("home in French by default, with the builder credit and legal identity in the footer", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/fr$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Pilotez vos chantiers");
    await expect(page.getByText("Built by ETS MONTHE NETWORK")).toBeVisible();
    await expect(page.getByText("Conçu et développé par ETS MONTHE NETWORK (données de test).")).toBeVisible();
    await expectAccessible(page, "home");
  });

  test("language switch keeps the page and changes to English", async ({ page }) => {
    await page.goto("/fr/pricing");
    await page.getByRole("button", { name: /English/ }).click();
    await expect(page).toHaveURL(/\/en\/pricing$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pricing");
  });

  test("pricing shows plans and prices from the API only", async ({ page }) => {
    await page.goto("/fr/pricing");
    const pro = page.locator('[data-plan="PLAN_PROFESSIONNEL"]');
    await expect(pro).toContainText("Professionnel");
    await expect(pro).toContainText("Recommandé");
    await expect(pro).toContainText(/75\s000\s?FCFA|75\s000\sXAF/);
    await expect(page.locator('[data-plan="PLAN_ENTREPRISE"]')).toContainText("Sur devis");
    await page.getByLabel("Annuel").check();
    await expect(pro).toContainText(/750\s000/);
    await expectAccessible(page, "pricing");
  });

  test("downloads show the signed Windows release and no Linux release", async ({ page }) => {
    await page.goto("/fr/downloads");
    await expect(page.getByRole("heading", { name: "Windows" })).toBeVisible();
    await expect(page.getByText("Version 1.4.2")).toBeVisible();
    await expect(page.getByRole("link", { name: "Télécharger" })).toHaveAttribute("href", /ConstructEase-1\.4\.2\.msix$/);
    await expect(page.getByText("Aucune version publiée pour cette plateforme.")).toBeVisible();
    await expectAccessible(page, "downloads");
  });

  test("features, legal and status pages", async ({ page }) => {
    await page.goto("/fr/features");
    await expect(page.getByRole("table", { name: "Disponibilité des modules par surface" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Visionneuse BIM/ })).toContainText("Visionneuse légère");
    await expectAccessible(page, "features");
    await page.goto("/fr/legal");
    await expect(page.getByText("ETS MONTHE NETWORK").first()).toBeVisible();
    await expect(page.getByText("Texte en attente de validation juridique.")).toBeVisible();
    await expectAccessible(page, "legal");
    await page.goto("/fr/status");
    await expect(page.getByText("Tous les services sont opérationnels")).toBeVisible();
    await expectAccessible(page, "status");
  });

  test("security headers and nonce-based CSP", async ({ page }) => {
    const res = await page.goto("/fr");
    const csp = res?.headers()["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res?.headers()["x-content-type-options"]).toBe("nosniff");
  });

  test("unknown page shows the not-found screen", async ({ page }) => {
    const res = await page.goto("/fr/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  });
});
