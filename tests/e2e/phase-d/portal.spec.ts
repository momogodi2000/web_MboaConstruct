import { expect, expectAccessible, mutateWorld, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}/portal`;

test.describe("Phase D — external portals (client, supplier, subcontractor)", () => {
  test("client: shared documents only, review stamp, collaboration navigation", async ({ page }) => {
    await signIn(page, "cli@demo.cm");
    await page.goto(`${base}/documents`);
    const nav = page.getByRole("navigation").filter({ hasText: "Collaboration" }).first();
    for (const name of ["Documents", "Discussions", "Validations"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    // A client has no payment-history right (M6-09): the entry is not offered.
    await expect(nav.getByRole("link", { name: "Paiements", exact: true })).toHaveCount(0);
    const table = page.getByRole("table", { name: "Documents" });
    await expect(table.getByText("Plan de ferraillage dalle R+2")).toBeVisible();
    await expect(table.getByText("Contrat de sous-traitance", { exact: false })).toHaveCount(0);
    await expectAccessible(page, "client documents");
    await table.getByRole("button", { name: "Viser Plan de ferraillage dalle R+2" }).click();
    const dialog = page.getByRole("dialog", { name: "Viser « Plan de ferraillage dalle R+2 »" });
    await dialog.getByLabel("Visa").selectOption("APPROVED");
    await expectAccessible(page, "stamp dialog");
    await dialog.getByRole("button", { name: "Apposer le visa" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Visa apposé sur « Plan de ferraillage dalle R+2 »." })).toBeVisible();
    await expect(table.getByRole("button", { name: /^Viser/ })).toHaveCount(0);
  });

  test("supplier: draft and submit an invoice; no approval rights", async ({ page }) => {
    await signIn(page, "fou@demo.cm");
    await page.goto(`${base}/invoices`);
    const table = page.getByRole("table", { name: "Factures" });
    await expect(table.getByText("FOU-778")).toBeVisible();
    await expect(table.getByText("FAC-2026-041")).toHaveCount(0);
    await page.getByLabel(/^Numéro/).fill("FOU-791");
    await page.getByLabel("Notes").fill("Livraison ciment CPJ 42.5");
    await page.getByRole("button", { name: "Créer le brouillon" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Facture FOU-791 créée en brouillon." })).toBeVisible();
    await table.getByRole("button", { name: "Soumettre la facture FOU-791" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Facture FOU-791 mise à jour." })).toBeVisible();
    await expect(table.getByRole("row").filter({ hasText: "FOU-791" })).toContainText("Soumise");
    await expectAccessible(page, "supplier invoices");
    // No approval right at all (M5-07, M6-02, M6-03): the page is refused, not shown empty.
    await page.goto(`${base}/approvals`);
    await expect(page.getByRole("heading", { name: "Accès non autorisé" })).toBeVisible();
    await expectAccessible(page, "supplier approvals");
  });

  test("subcontractor submits a work statement; the contractor approves statements and orders", async ({ page }) => {
    await signIn(page, "str@demo.cm");
    await page.goto(`${base}/invoices`);
    const sit = page.getByRole("table", { name: "Situations de travaux" });
    await expect(sit.getByText("Soumise").first()).toBeVisible(); // data loaded: the form is hydrated
    const form = page.getByRole("form", { name: "Nouvelle situation" });
    await form.getByLabel("Début de période").fill("2026-12-01");
    await form.getByLabel("Fin de période").fill("2026-12-31");
    await form.getByLabel(/^Montant cumulé à date/).fill("15000000");
    await form.getByRole("button", { name: "Créer la situation" }).click();
    const created = page.getByRole("status").filter({ hasText: /Situation SIT-\S+ créée\./ });
    await expect(created).toBeVisible();
    const number = /Situation (\S+) créée/.exec((await created.textContent()) ?? "")![1]!;
    await sit.getByRole("button", { name: `Soumettre la situation ${number}` }).click();
    await expect(page.getByRole("status").filter({ hasText: `Situation ${number} mise à jour.` })).toBeVisible();
    await expect(sit.getByRole("button", { name: `Approuver la situation ${number}` })).toHaveCount(0);
    await expectAccessible(page, "subcontractor statements");

    // Each mock session has its own world, so the contractor approves the seeded submitted statement
    // (the cross-user hand-off on shared data is covered by the Sprint 12 scenarios).
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/approvals`);
    const pending = page.getByRole("table", { name: "Situations soumises" });
    await pending.getByRole("button", { name: "Approuver la situation SIT-2026-011" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Situation SIT-2026-011 mise à jour." })).toBeVisible();
    await expect(pending.getByText("SIT-2026-011")).toHaveCount(0);
    const orders = page.getByRole("table", { name: "Bons de commande" });
    await orders.getByRole("button", { name: "Approuver le bon de commande BC-2026-019" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Bon de commande BC-2026-019 approuvé." })).toBeVisible();
    await expectAccessible(page, "contractor approvals");
  });

  test("invoice notes: a concurrent desktop change is a conflict, never overwritten", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(`${base}/invoices`);
    const table = page.getByRole("table", { name: "Factures" });
    await table.getByRole("button", { name: "Modifier la facture FOU-778" }).click();
    const dialog = page.getByRole("dialog", { name: "Modifier la facture FOU-778" });
    await mutateWorld(page, { op: "patch", key: "rows.invoices", match: { id: "fa-3" }, value: { version: 6, notes: "Saisi sur le bureau" } });
    await dialog.getByLabel("Notes").fill("Saisi sur le web");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    const conflict = dialog.getByRole("alert").filter({ hasText: "Modification concurrente" });
    await expect(conflict).toBeVisible();
    await expect(conflict.getByText("Version actuelle sur le serveur : 6")).toBeVisible();
    await expectAccessible(page, "invoice conflict");
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/v1/invoices/") && r.request().method() === "GET"),
      conflict.getByRole("button", { name: "Recharger la dernière version" }).click(),
    ]);
    // The response can arrive before the table re-renders: reopen until the form shows it.
    await expect(async () => {
      if (await dialog.isVisible()) await page.keyboard.press("Escape");
      await table.getByRole("button", { name: "Modifier la facture FOU-778" }).click();
      await expect(dialog.getByLabel("Notes")).toHaveValue("Saisi sur le bureau", { timeout: 1500 });
    }).toPass({ timeout: 15000 });
  });

  test("finance records a payment; payment history serves the PDF receipt", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(`${base}/invoices`);
    const table = page.getByRole("table", { name: "Factures" });
    await table.getByRole("button", { name: "Encaisser la facture FAC-2026-038" }).click();
    const dialog = page.getByRole("dialog", { name: "Encaisser la facture FAC-2026-038" });
    await expect(dialog.getByLabel("Montant reçu")).toHaveValue("1800000.00");
    await dialog.getByLabel("Référence du paiement").fill("VIR-2026-77");
    await dialog.getByRole("button", { name: "Enregistrer le paiement" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Paiement enregistré sur la facture FAC-2026-038." })).toBeVisible();
    await expect(table.getByRole("row").filter({ hasText: "FAC-2026-038" })).toContainText("Payée");

    await page.goto(`${base}/payments`);
    const receipt = page.getByRole("link", { name: "Télécharger le reçu FAC-2026-038" });
    await expect(receipt).toBeVisible();
    const href = await receipt.getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
    await expectAccessible(page, "payments");
  });

  test("discussions between the team and external partners", async ({ page }) => {
    await signIn(page, "fou@demo.cm");
    await page.goto(`${base}/discussions`);
    await page.getByRole("button", { name: "Ouvrir Planning de coulage R+2" }).click();
    const thread = page.getByRole("list", { name: "Messages" });
    await expect(thread.getByText("Livraison confirmée : 2 toupies de 8 m³.")).toBeVisible();
    await page.getByLabel("Votre message").fill("Toupies confirmées pour 6 h 30.");
    await page.getByRole("button", { name: "Envoyer" }).click();
    await expect(thread.getByText("Toupies confirmées pour 6 h 30.")).toBeVisible();
    // Only the author or the contractor may close a discussion.
    await expect(page.getByRole("button", { name: "Clore la discussion" })).toHaveCount(0);
    await expectAccessible(page, "discussions");
  });

  test("English locale", async ({ page }) => {
    await signIn(page, "cli@demo.cm");
    await page.goto(`/en/workspace/${ORG_SAWA}/portal/documents`);
    await expect(page.getByRole("heading", { level: 1, name: "Project documents" })).toBeVisible();
    await expectAccessible(page, "documents en");
  });
});
