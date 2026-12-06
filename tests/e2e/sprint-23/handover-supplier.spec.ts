import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}/portal`;

test.describe("Sprint 23 — client defect portal", () => {
  test("the client reports a defect on works under warranty", async ({ page }) => {
    await signIn(page, "cli@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Réception et garantie" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Réception et garantie" })).toBeVisible();
    await expectAccessible(page, "defect portal");
    const form = page.getByRole("form", { name: "Signaler un désordre" });
    await form.getByLabel(/^Désordre/).fill("Fissure en façade");
    await form.getByLabel(/^Emplacement/).fill("Façade est, 3e étage");
    await form.getByLabel(/^Gravité/).selectOption("MAJOR");
    await form.getByLabel(/^Description/).fill("Fissure verticale de 1 m sous la fenêtre de la chambre.");
    await form.getByRole("button", { name: "Envoyer le signalement" }).click();
    await expect(page.getByRole("status")).toContainText("envoyé");
    await expect(page.getByRole("row", { name: /Fissure en façade/ })).toContainText("Majeure");
  });

  test("the contractor acknowledges a defect", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/defects`);
    const row = page.getByRole("row", { name: /Infiltration en toiture-terrasse/ });
    await expect(row).toContainText("Réponse en retard");
    await row.getByRole("button", { name: "Prendre en compte : RES-2026-004" }).click();
    await expect(page.getByRole("status")).toContainText("RES-2026-004 : Prise en compte.");
  });
});

test.describe("Sprint 23 — M11-02 supplier space", () => {
  test("a supplier updates the catalogue and answers a request for quotation", async ({ page }) => {
    await signIn(page, "fou@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Espace fournisseur" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Espace fournisseur" })).toBeVisible();
    await expectAccessible(page, "supplier space");
    await page.getByRole("button", { name: "Rendre indisponible Acier HA12 (barre 12 m)" }).click();
    await expect(page.getByRole("status")).toContainText("« Acier HA12 (barre 12 m) » est indisponible.");
    await page.getByRole("button", { name: "Répondre à DDP-2026-018" }).click();
    const quote = page.getByRole("form", { name: "Offre pour DDP-2026-018" });
    await quote.getByLabel(/^Montant total/).fill("3120000");
    await quote.getByLabel(/^Conditions de paiement/).fill("30 jours fin de mois");
    await quote.getByLabel(/^Précisions/).fill("Livraison sur chantier incluse.");
    await expectAccessible(page, "quotation form");
    await quote.getByRole("button", { name: "Envoyer l'offre" }).click();
    await expect(page.getByText("Votre offre pour DDP-2026-018 est envoyée.")).toBeVisible();
  });

  test("other roles do not see the supplier space", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await expect(page.getByRole("navigation", { name: "Navigation de l'espace de travail" }).getByRole("link", { name: "Espace fournisseur" })).toHaveCount(0);
  });
});
