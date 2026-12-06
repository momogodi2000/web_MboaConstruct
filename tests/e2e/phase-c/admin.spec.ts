import { expect, expectAccessible, mutateWorld, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/admin/${ORG_SAWA}`;

test.describe("Phase C — organization administration (AO, web-only)", () => {
  test("overview, navigation and accessibility", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(base);
    await expect(page.getByRole("heading", { level: 1, name: "Administration" })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Administration de l'organisation" });
    for (const name of ["Membres et sièges", "Invitations", "Rôles", "Politique de sécurité", "Appareils", "Abonnement et factures", "Journal d'audit", "Profil de l'organisation"]) {
      await expect(nav.getByRole("link", { name })).toBeVisible();
    }
    await expect(page.getByText("Professionnel").first()).toBeVisible();
    await expect(page.getByText("Limite atteinte").first()).toBeVisible();
    await expectAccessible(page, "admin overview");
  });

  test("a non-AO member gets the permission screen, a non-member a 404", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(base);
    await expect(page.getByRole("heading", { name: "Accès non autorisé" })).toBeVisible();
    await expectAccessible(page, "admin denied");
    const res = await page.goto("/fr/admin/33333333-3333-4333-8333-333333333333");
    expect(res?.status()).toBe(404);
  });

  test("member role change uses If-Match; a concurrent desktop change is shown, never overwritten", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(`${base}/members`);
    const ing = page.getByRole("combobox", { name: "Rôle de ing@demo.cm" });
    await ing.selectOption("CP");
    await ing.locator("xpath=ancestor::tr").getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rôle de Inès Ngono enregistré." })).toBeVisible();

    // Load the table first so the record is read, then simulate a change made in the desktop app.
    await page.getByRole("combobox", { name: "Rôle de fin@demo.cm" }).waitFor();
    await mutateWorld(page, { op: "patch", key: `rows.members:${ORG_SAWA}`, match: { id: "mem-u-fin-1111" }, value: { version: 7 } });
    const fin = page.getByRole("combobox", { name: "Rôle de fin@demo.cm" });
    await fin.selectOption("DOC");
    await fin.locator("xpath=ancestor::tr").getByRole("button", { name: "Enregistrer" }).click();
    const conflict = page.getByRole("alert").filter({ hasText: "Modification concurrente" });
    await expect(conflict).toBeVisible();
    await expect(conflict.getByText("Version actuelle sur le serveur : 7")).toBeVisible();
    await expectAccessible(page, "members conflict");
    await conflict.getByRole("button", { name: "Recharger la dernière version" }).click();
    await expect(conflict).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Rôle de fin@demo.cm" })).toHaveValue("FIN");
  });

  test("invite then revoke", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(`${base}/invitations`);
    await page.getByLabel("Adresse e-mail").fill("chef.chantier@example.cm");
    await page.getByLabel("Rôle", { exact: true }).selectOption("TEC");
    await page.getByRole("button", { name: "Envoyer l'invitation" }).click();
    await expect(page.getByText("Invitation envoyée à chef.chantier@example.cm.")).toBeVisible();
    await page.getByRole("button", { name: "Révoquer l'invitation de chef.chantier@example.cm" }).click();
    await expect(page.getByText("Invitation révoquée.")).toBeVisible();
    await expectAccessible(page, "invitations");
  });

  test("custom roles are a plan denial on Professionnel (no crash, upgrade path for AO)", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(`${base}/roles`);
    await expect(page.getByRole("table", { name: "Rôles disponibles" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Non inclus dans votre abonnement" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Créer le rôle" })).toHaveCount(0);
    await expectAccessible(page, "roles");
  });

  test("security policy, devices, profile and audit", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.goto(`${base}/security`);
    await page.getByLabel("Exiger la double authentification").check();
    await page.getByLabel(/^Durée de session/).fill("8");
    await page.getByRole("button", { name: "Enregistrer la politique" }).click();
    await expect(page.getByText("Politique de sécurité enregistrée.")).toBeVisible();
    await expectAccessible(page, "security policy");

    await page.goto(`${base}/devices`);
    await page.getByRole("button", { name: "Révoquer l'appareil ING-LAPTOP" }).click();
    await page.getByRole("dialog").getByLabel("Motif").fill("Départ de l'ingénieur");
    await page.getByRole("dialog").getByRole("button", { name: "Révoquer l'appareil" }).click();
    await expect(page.getByText("Appareil ING-LAPTOP révoqué.")).toBeVisible();
    await expectAccessible(page, "devices");

    await page.goto(`${base}/profile`);
    await page.getByLabel("Téléphone").fill("+237699112233");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Profil enregistré.")).toBeVisible();
    await expectAccessible(page, "profile");

    await page.goto(`${base}/audit`);
    const table = page.getByRole("table", { name: "Entrées du journal d'audit" });
    await expect(table.getByText("security_policy.updated")).toBeVisible();
    await expect(table.getByText("device.revoked")).toBeVisible();
    await page.getByLabel("Action").fill("device");
    await page.getByRole("button", { name: "Filtrer" }).click();
    await expect(table.getByText("security_policy.updated")).toHaveCount(0);
    await expectAccessible(page, "audit");
  });

  test("billing: quote then hosted checkout redirect; downgrade is scheduled", async ({ page }) => {
    await signIn(page, "ao@demo.cm");
    await page.route("https://checkout.mock.test/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<html lang='fr'><title>Paiement</title><h1>Page du prestataire</h1></html>" }));
    await page.goto(`${base}/billing`);
    await expect(page.getByRole("table", { name: "Factures d'abonnement" })).toBeVisible();
    await expectAccessible(page, "billing");
    await page.getByLabel("Nouvelle offre").selectOption("PLAN_ESSENTIEL");
    await page.getByRole("button", { name: "Programmer la rétrogradation" }).click();
    await expect(page.getByText("Rétrogradation programmée.")).toBeVisible();
    await page.getByRole("button", { name: "Annuler ce changement" }).click();
    await expect(page.getByText("Changement d'offre annulé.")).toBeVisible();

    await page.getByLabel("Nouvelle offre").selectOption("PLAN_ENTREPRISE");
    await page.getByRole("button", { name: "Voir le devis" }).click();
    await expect(page.getByRole("region", { name: "Devis" })).toBeVisible();
    await page.getByLabel("Numéro mobile money").fill("+237699000000");
    await page.getByRole("button", { name: "Payer et changer d'offre" }).click();
    await expect(page).toHaveURL(/checkout\.mock\.test\/pay\//);
  });
});
