import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}`;

test.describe("Sprint 20 — approval inbox", () => {
  test("a finance manager approves step 1 of 2; the requester cannot approve their own order", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(base);
    await page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Boîte de validation" }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/approvals$`));
    const table = page.getByRole("table", { name: "Demandes en attente de votre décision" });
    const row = table.getByRole("row", { name: /FAC-2026-014/ });
    await expect(row).toContainText("1 sur 2 — Contrôle financier");
    await expectAccessible(page, "approval inbox");
    await row.getByRole("button", { name: "Examiner FAC-2026-014" }).click();
    const dialog = page.getByRole("dialog", { name: "Demande FAC-2026-014" });
    await dialog.getByRole("button", { name: "Refuser" }).click();
    await expect(dialog.getByText("Indiquez le motif (5 caractères minimum).")).toBeVisible();
    await expectAccessible(page, "approval dialog with error");
    await dialog.getByRole("button", { name: "Approuver" }).click();
    await expect(page.getByRole("status")).toContainText("FAC-2026-014 approuvée : elle passe à l'étape suivante.");
    await expect(row).toHaveCount(0);
  });

  test("separation of duties: no decision buttons on one's own request", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/approvals`);
    const own = page.getByRole("row", { name: /BC-0042/ });
    await own.getByRole("button", { name: "Détails BC-0042" }).click();
    const dialog = page.getByRole("dialog", { name: "Demande BC-0042" });
    await expect(dialog.getByText("Vous êtes l'auteur de cette demande : une autre personne doit la valider.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Approuver" })).toHaveCount(0);
  });
});

test.describe("Sprint 20 — global search", () => {
  test("the top bar search lists only what the role may read, with links", async ({ page }) => {
    await signIn(page, "tec@demo.cm");
    await page.goto(base);
    await page.getByRole("searchbox", { name: "Termes recherchés" }).fill("dalle");
    await page.getByRole("button", { name: "Rechercher partout", exact: true }).click();
    await expect(page).toHaveURL(/\/search\?q=dalle$/);
    const results = page.getByRole("region", { name: "Résultats de recherche" });
    await expect(results.getByRole("listitem")).toHaveCount(2);
    await expect(results).not.toContainText("FAC-2026-014");
    await expect(results.locator("mark").first()).toHaveText("dalle");
    await expectAccessible(page, "search results");
    await results.getByRole("link", { name: "Coulage dalle R+2" }).click();
    await expect(page).toHaveURL(/\/operations\/tasks\?project=/);
  });
});

test.describe("Sprint 20 — calendar", () => {
  test("month grid, agenda and iCalendar export", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/calendar`);
    await expect(page.getByRole("heading", { level: 1, name: "Calendrier" })).toBeVisible();
    const grid = page.getByRole("table");
    await expect(grid.getByText("Réunion de chantier hebdomadaire")).toBeVisible();
    await expectAccessible(page, "calendar month");
    await page.getByRole("button", { name: "Agenda" }).click();
    await expect(page.getByRole("list", { name: "Agenda" })).toContainText("Réunion de chantier hebdomadaire");
    await expectAccessible(page, "calendar agenda");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exporter (.ics)" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^constructease-\d{4}-\d{2}\.ics$/);
  });

  test("a client guest without planning access gets the denial screen", async ({ page }) => {
    await signIn(page, "fou@demo.cm");
    await page.goto(`${base}/calendar`);
    await expect(page.getByRole("region", { name: "Accès non autorisé" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Calendrier" })).toHaveCount(0);
  });
});
