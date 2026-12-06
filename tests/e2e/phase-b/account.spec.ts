import { expect, expectAccessible, signIn, test } from "../support/fixtures";

test.describe("Phase B — account portal", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, "cp@demo.cm");
  });

  test("overview lists identity and organizations", async ({ page }) => {
    await page.goto("/fr/account");
    await expect(page.getByRole("heading", { name: "Chantal Mbarga" })).toBeVisible();
    await expect(page.getByRole("link", { name: "BTP Sawa SARL" })).toBeVisible();
    await expect(page.getByText("Client", { exact: true })).toBeVisible();
    await expectAccessible(page, "account overview");
  });

  test("profile update shows server validation then saves", async ({ page }) => {
    await page.goto("/fr/account/profile");
    await page.getByLabel("Prénom").fill("");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Ce champ ne peut être vide.")).toBeVisible();
    await page.getByLabel("Prénom").fill("Chantale");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status")).toHaveText("Profil enregistré.");
    await expectAccessible(page, "profile");
  });

  test("security: enable TOTP and see recovery codes; sessions listed", async ({ page }) => {
    await page.goto("/fr/account/security");
    await expect(page.getByRole("table", { name: "Sessions de connexion" })).toContainText("ConstructEase Desktop 1.4.2");
    await page.getByRole("button", { name: "Utiliser une application d'authentification" }).click();
    await expect(page.getByText("JBSWY3DPEHPK3PXP")).toBeVisible();
    await page.getByLabel("Code").fill("123456");
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByText("AAAA-1111")).toBeVisible();
    await expect(page.getByText("Activée (totp)")).toBeVisible();
    await expectAccessible(page, "security");
  });

  test("notification preferences reject an invalid phone number", async ({ page }) => {
    await page.goto("/fr/account/notifications");
    await expect(page.locator("[data-push-state]")).toHaveText(/pas encore configurées|ne prend pas en charge/);
    await page.getByLabel("SMS").check();
    await page.getByLabel("Numéro de téléphone").fill("6990000");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText(/Numéro invalide/)).toBeVisible();
    await page.getByLabel("Numéro de téléphone").fill("+237699000000");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status")).toHaveText("Préférences enregistrées.");
    await expectAccessible(page, "notification preferences");
  });

  test("privacy: deletion request can be made and cancelled; activity is paginated", async ({ page }) => {
    await page.goto("/fr/account/privacy");
    await page.getByRole("button", { name: "Demander la suppression" }).click();
    await page.getByLabel("Motif (facultatif)").fill("Test");
    await page.getByRole("button", { name: "Envoyer la demande" }).click();
    await expect(page.getByText("Demande en cours")).toBeVisible();
    await page.getByRole("button", { name: "Annuler la demande" }).click();
    await expect(page.getByRole("button", { name: "Demander la suppression" })).toBeVisible();
    await page.getByRole("navigation", { name: "Page" }).getByRole("button", { name: "Suivant" }).click();
    await expect(page.getByText("Page 2")).toBeVisible();
    await expectAccessible(page, "privacy");
  });

  test("payments history", async ({ page }) => {
    await page.goto("/fr/account/payments");
    await expect(page.getByRole("table", { name: "Historique des paiements" })).toContainText("INV-2026-0042");
    await expectAccessible(page, "payments");
  });

  test("invitation accepted by a user without organization opens the workspace", async ({ page }) => {
    await signIn(page, "new@demo.cm");
    await page.goto("/fr/workspace");
    await expect(page.getByRole("heading", { name: "Aucune organisation" })).toBeVisible();
    await page.goto("/fr/account/invitations");
    await expect(page.getByRole("heading", { name: "Immobilière du Wouri" })).toBeVisible();
    await expectAccessible(page, "invitations");
    await page.getByRole("button", { name: "Accepter" }).click();
    await expect(page.getByText("Aucune invitation en attente.")).toBeVisible();
    await page.goto("/fr/workspace");
    await expect(page.getByRole("heading", { name: "Tableau de bord de l'ingénieur" })).toBeVisible();
  });
});
