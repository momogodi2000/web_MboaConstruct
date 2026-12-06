import { expect, expectAccessible, ORG_RO, ORG_SAWA, ORG_WOURI, PROJECT_A, signIn, test } from "../support/fixtures";

test.describe("Phase B — workspace foundation", () => {
  test("dynamic navigation from the effective feature map", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    const nav = page.getByRole("navigation", { name: "Navigation de l'espace de travail" });
    await expect(nav.getByRole("link", { name: "Gestion de projet" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Communication" })).toBeVisible();
    await expect(page.getByText("Chef de projet", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Immeuble R+4 Bonapriso" }).first()).toBeVisible();
    await expectAccessible(page, "CP dashboard");
  });

  test("module page lists features; desktop-exclusive ones explain, never sell", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}/estimating`);
    const table = page.getByRole("table", { name: /Fonctionnalités du module Estimation des coûts/ });
    await expect(table).toBeVisible();
    await expect(table.getByText("Consultation").first()).toBeVisible();
    const desktopLink = table.getByRole("link", { name: "Application de bureau" }).first();
    await expect(desktopLink).toBeVisible();
    await expectAccessible(page, "module overview");
    await desktopLink.click();
    await expect(page).toHaveURL(/desktop-required\?feature=/);
    await expect(page.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Télécharger l'application" })).toBeVisible();
    await expect(page.getByText("Voir les offres")).toHaveCount(0);
    await expectAccessible(page, "desktop required");
  });

  test("organization switch changes role, navigation and dashboard", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await page.getByLabel("Organisation").selectOption(ORG_WOURI);
    await expect(page).toHaveURL(new RegExp(`/workspace/${ORG_WOURI}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Portail client");
    await expect(page.getByText("Projets accessibles")).toHaveCount(0);
  });

  test("a non-member organization is not found", async ({ page }) => {
    await signIn(page, "cli@demo.cm");
    const res = await page.goto(`/fr/workspace/${ORG_WOURI}`);
    expect(res?.status()).toBe(404);
  });

  test("external guest: client portal, no plan upsell", async ({ page }) => {
    await signIn(page, "cli@demo.cm");
    await page.goto("/fr/workspace");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Portail client");
    await expect(page.getByText("Voir les offres")).toHaveCount(0);
    await expectAccessible(page, "client portal");
  });

  test("read-only subscription shows the banner on every page", async ({ page }) => {
    await signIn(page, "ro@demo.cm");
    await page.goto(`/fr/workspace/${ORG_RO}`);
    await expect(page.getByRole("status").filter({ hasText: "Abonnement en lecture seule" })).toBeVisible();
  });

  test("project selector opens the project page", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}`);
    await page.getByLabel("Projet").selectOption(PROJECT_A);
    await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT_A}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Immeuble R+4 Bonapriso");
  });

  test("notifications: unread count, mark as read, unsafe links never followed", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/fr/workspace/${ORG_SAWA}/notifications`);
    await expect(page.getByRole("link", { name: "Notifications : 2 non lues" })).toBeVisible();
    const phishing = page.locator("li", { hasText: "Plan de ferraillage partagé" });
    await expect(phishing.getByRole("link")).toHaveCount(0);
    await expectAccessible(page, "notifications");
    await page.getByRole("button", { name: "Tout marquer comme lu" }).click();
    await expect(page.getByRole("button", { name: "Marquer comme lue" })).toHaveCount(0);
  });
});
