import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}`;

test.describe("Sprint 21 — imports", () => {
  // P0-07 is desktop-only in the feature catalog: the web route exists and says so, never a paywall.
  // The import centre itself is covered by the unit suite against the same mock routes.
  test("the import centre says it runs in the desktop application", async ({ page }) => {
    await signIn(page, "ing@demo.cm");
    await page.goto(base);
    await page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Imports" }).click();
    await expect(page).toHaveURL(/\/imports$/);
    await expect(page.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeVisible();
    await expectAccessible(page, "imports desktop required");
  });
});

test.describe("Sprint 21 — reports", () => {
  test("an export is prepared on the server and downloaded; a schedule is created", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/reports`);
    await page.getByLabel("Données").selectOption("project_tasks");
    await page.getByLabel("Format").selectOption("csv");
    await page.getByRole("button", { name: "Préparer l'export" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Télécharger Tâches" }).click();
    expect((await download).suggestedFilename()).toMatch(/^constructease-project_tasks-\d{4}-\d{2}-\d{2}\.csv$/);
    await expectAccessible(page, "reports");
    await page.getByLabel(/^Nom/).fill("Hebdo chantier");
    await page.getByLabel(/^Destinataires/).fill("a@btpsawa.cm");
    await page.getByRole("button", { name: "Programmer", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("« Hebdo chantier » est programmé.");
    await expect(page.getByRole("table", { name: "Rapports programmés" })).toContainText("Hebdo chantier");
  });
});

test.describe("Sprint 21 — workspace support", () => {
  test("support page of the workspace, with the widget", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/support`);
    await expect(page.getByRole("heading", { level: 1, name: "Assistance" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Mes demandes pour cette organisation" })).toBeVisible();
    await expectAccessible(page, "workspace support");
    await page.getByRole("link", { name: "Nouvelle demande" }).click();
    await expect(page).toHaveURL(/\/account\/support\/new\?organization=/);
  });
});
