import { expect, expectAccessible, MOCK, mockSession, signIn, test } from "../support/fixtures";

test.describe("Phase C — Super Admin console (web-only, least privilege)", () => {
  test("platform owner: dashboard and every section", async ({ page }) => {
    await signIn(page, "sa@demo.cm");
    await page.goto("/fr/super-admin");
    await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord plateforme" })).toBeVisible();
    await expect(page.getByText("Propriétaire de la plateforme")).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Super administration" });
    await expect(nav.getByRole("link", { name: "Sauvegardes" })).toBeVisible();
    expect(await nav.getByRole("link").count()).toBeGreaterThanOrEqual(15);
    await expectAccessible(page, "platform dashboard");
  });

  test("each sub-role sees only its sections; others get the permission screen", async ({ page }) => {
    await signIn(page, "rm@demo.cm");
    await page.goto("/fr/super-admin/releases");
    const nav = page.getByRole("navigation", { name: "Super administration" });
    await expect(nav.getByRole("link", { name: "Versions bureau" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Remboursements" })).toHaveCount(0);
    await page.goto("/fr/super-admin/refunds");
    await expect(page.getByRole("heading", { name: "Accès non autorisé" })).toBeVisible();
    await expectAccessible(page, "sub-role denied");
  });

  test("a user without platform role cannot open the console", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/super-admin");
    await expect(page.getByRole("heading", { name: "Accès non autorisé" })).toBeVisible();
  });

  test("finance manager: refund four-eyes approval and coupon creation", async ({ page }) => {
    await signIn(page, "fm@demo.cm");
    await page.goto("/fr/super-admin/refunds");
    await expect(page.getByText(/seconde approbation doit venir/)).toBeVisible();
    await page.getByRole("button", { name: "Approuver le remboursement du paiement tx-1" }).click();
    await expect(page.getByText("Remboursement approuvé.")).toBeVisible();
    await expectAccessible(page, "refunds");

    await page.goto("/fr/super-admin/coupons");
    await page.getByLabel(/^Code/).fill("pme2027");
    await page.getByLabel(/^Remise/).fill("10");
    await page.getByRole("button", { name: "Créer le coupon" }).click();
    await expect(page.getByText("Coupon PME2027 créé.")).toBeVisible();
    await expectAccessible(page, "coupons");
  });

  test("release manager: draft manifest, publish, revoke", async ({ page }) => {
    await signIn(page, "rm@demo.cm");
    await page.goto("/fr/super-admin/releases");
    await page.getByLabel("Version", { exact: true }).fill("1.5.0");
    await page.getByLabel("Système").selectOption("linux");
    await page.getByLabel("Adresse de téléchargement (HTTPS)").fill("https://downloads.example.cm/ConstructEase-1.5.0.AppImage");
    await page.getByLabel("Empreinte SHA-256").fill("e".repeat(64));
    await page.getByLabel("Taille (octets)").fill("102000000");
    await page.getByRole("button", { name: "Créer le manifeste" }).click();
    await expect(page.getByText("Manifeste 1.5.0 créé (brouillon).")).toBeVisible();
    await page.getByRole("button", { name: "Publier 1.5.0 (linux)" }).click();
    await expect(page.getByText("Version 1.5.0 publiée.")).toBeVisible();
    await page.getByRole("button", { name: "Révoquer 1.5.0 (linux)" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Révoquer" }).click();
    await expect(page.getByText("Version 1.5.0 révoquée.")).toBeVisible();
    await expectAccessible(page, "releases");
  });

  test("feature availability is shared data: switched off for every organization", async ({ page }) => {
    await signIn(page, "sa@demo.cm");
    await page.goto("/fr/super-admin/features");
    await page.getByRole("searchbox", { name: /Rechercher une fonctionnalité/ }).fill("M3-01");
    await page.getByRole("button", { name: "Modifier la disponibilité de M3-01" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Message (français)").fill("Maintenance planifiée du module");
    await expectAccessible(page, "feature dialog");
    await dialog.getByRole("button", { name: "Appliquer" }).click();
    await expect(page.getByText("Disponibilité de M3-01 mise à jour.")).toBeVisible();
    const world = (await (await page.request.get(`${MOCK}/__mock/world/${await mockSession(page)}`)).json()) as { data: { orgs: { killed: string[] }[] } };
    expect(world.data.orgs.every((o) => o.killed.includes("M3-01"))).toBe(true);
  });

  test("operations pages are accessible", async ({ page }) => {
    // Ten pages, each with a full axe scan: more than the default per-test budget on a loaded runner.
    test.setTimeout(120_000);
    await signIn(page, "sa@demo.cm");
    for (const path of ["organizations", "transactions", "proformas", "payment-switches", "overrides", "devices", "deletions", "backups", "health", "audit"]) {
      await page.goto(`/fr/super-admin/${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
      await expectAccessible(page, `super-admin ${path}`);
    }
  });
});
