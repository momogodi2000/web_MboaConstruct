import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}/operations`;

test.describe("Sprint 22 — M15 equipment", () => {
  test("the register is read-only on the web, with utilisation, fuel and work orders", async ({ page }) => {
    await signIn(page, "ing@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Matériel" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Matériel et engins" })).toBeVisible();
    await expect(page.getByText(/se saisissent dans l'application de bureau/)).toBeVisible();
    await expectAccessible(page, "equipment register");
    await page.getByRole("button", { name: "Voir le détail de Bétonnière 350 L" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("table", { name: "Ordres de travail de maintenance" })).toContainText("En retard");
    await expectAccessible(page, "equipment detail");
  });

  test("roles without equipment access do not see it", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await expect(page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Matériel" })).toHaveCount(0);
  });
});

test.describe("Sprint 22 — M16 contracts", () => {
  test("a claim is decided by a person with a reason; transitions come from the server", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(`${base}/contracts`);
    await expect(page.getByRole("heading", { level: 1, name: "Contrats" })).toBeVisible();
    await expectAccessible(page, "contracts");
    await page.getByRole("button", { name: "Ouvrir le contrat CT-2026-004" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Passer à « Suspendu »" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Clos/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Statuer sur RCL-2026-003" }).click();
    const form = dialog.getByRole("region", { name: "Décision sur la réclamation RCL-2026-003" });
    await form.getByLabel("Décision").selectOption("PARTIALLY_ACCEPTED");
    await form.getByLabel("Montant accordé (XAF)").fill("20000000");
    await form.getByLabel(/^Motif/).fill("Surcoût justifié pour moitié par le rapport géotechnique.");
    await expectAccessible(page, "claim decision");
    await form.getByRole("button", { name: "Enregistrer la décision" }).click();
    await expect(dialog.getByRole("status")).toContainText("Réclamation RCL-2026-003 partiellement acceptée.");
    await expect(dialog.getByRole("row", { name: /RCL-2026-003/ })).toContainText("par Fabrice Nkoulou");
  });
});
