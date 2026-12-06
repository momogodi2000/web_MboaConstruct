import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

test.describe("Sprint 24 — Super Admin SaaS operations", () => {
  test("the SALES sub-role sees the CRM only and records a prospect without marketing consent", async ({ page }) => {
    await signIn(page, "sales@demo.cm");
    await page.goto("/fr/super-admin");
    const nav = page.getByRole("navigation").first();
    await expect(nav.getByRole("link", { name: "Prospects (CRM)" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Indicateurs financiers" })).toHaveCount(0);
    await nav.getByRole("link", { name: "Prospects (CRM)" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Prospects" })).toBeVisible();
    await expectAccessible(page, "CRM");
    const form = page.getByRole("form", { name: "Nouveau prospect" });
    await form.getByLabel(/^Organisation/).fill("Lomé Construction");
    await form.getByLabel(/^Contact/).fill("Kossi Amegah");
    await form.getByLabel(/^E-mail/).fill("k.amegah@lomecons.tg");
    await form.getByLabel(/^Pays/).fill("TG");
    await form.getByLabel(/^Origine/).fill("Recommandation");
    await form.getByRole("button", { name: "Enregistrer le prospect" }).click();
    await expect(page.getByRole("status")).toContainText("Prospect « Lomé Construction » enregistré.");
    await expect(page.getByRole("row", { name: /Lomé Construction/ })).toContainText("Pas de marketing");
  });

  test("the release manager withdraws a feature with the kill switch", async ({ page }) => {
    await signIn(page, "rm@demo.cm");
    await page.goto("/fr/super-admin/flags");
    const row = page.getByRole("row", { name: /bim-viewer-v2/ });
    await expect(row).toContainText("25 % des organisations");
    await expectAccessible(page, "feature flags");
    await row.getByRole("button", { name: "Modifier bim-viewer-v2" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Étape/).selectOption("KILLED");
    await dialog.getByLabel(/^Motif/).fill("Erreurs d'affichage sur Linux");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status")).toContainText("bim-viewer-v2 : Coupe-circuit.");
    await expect(page.getByRole("row", { name: /bim-viewer-v2/ })).toContainText("Personne en dehors de l'équipe");
  });

  test("the finance manager reads the financial metrics", async ({ page }) => {
    await signIn(page, "fm@demo.cm");
    await page.goto("/fr/super-admin/metrics");
    await expect(page.getByRole("table", { name: "Par offre" })).toContainText("Professionnel");
    await expect(page.getByText("Revenu annuel récurrent")).toBeVisible();
    await expectAccessible(page, "financial metrics");
  });
});

test.describe("Sprint 24 — billing portal, role dashboards, contextual help", () => {
  test("the organization admin cancels the subscription with a reason", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(`/fr/admin/${ORG_SAWA}/billing`);
    const form = page.getByRole("form", { name: "Résilier l'abonnement" });
    await form.getByRole("button", { name: "Résilier l'abonnement" }).click();
    await expect(form.getByText("Cochez la case pour confirmer.")).toBeVisible();
    await expectAccessible(page, "cancellation with errors");
    await form.getByLabel(/^Motif de la résiliation/).fill("Fin de nos chantiers");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Résilier l'abonnement" }).click();
    await expect(page.getByRole("status")).toContainText("Résiliation enregistrée");
    await expect(page.getByRole("alert").filter({ hasText: "Abonnement résilié" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Réactiver" })).toBeVisible();
  });

  test("the client dashboard has its own shortcuts, and help points to the page's topic", async ({ page }) => {
    await signIn(page, "cli@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    const shortcuts = page.getByRole("navigation", { name: "Raccourcis" });
    await expect(shortcuts.getByRole("link", { name: "Réception et garantie" })).toBeVisible();
    await expect(shortcuts.getByRole("link", { name: "Boîte de validation" })).toHaveCount(0);
    await page.getByRole("button", { name: "Aide", exact: true }).click();
    const help = page.getByRole("link", { name: "Aide sur cette page : tableau de bord" });
    await expect(help).toHaveAttribute("href", "/fr/help/articles?category=getting-started");
    await expectAccessible(page, "dashboard with help panel");
  });
});
