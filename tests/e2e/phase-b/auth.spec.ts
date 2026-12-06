import { expect, expectAccessible, ORG_SAWA, PASSWORD, signIn, test } from "../support/fixtures";

test.describe("Phase B — shared authentication", () => {
  test("wrong password shows a clear error", async ({ page }) => {
    await page.goto("/fr/login");
    await expectAccessible(page, "login");
    await page.getByLabel("Adresse e-mail").fill("cp@demo.cm");
    await page.getByLabel("Mot de passe").fill("wrong");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Adresse e-mail ou mot de passe incorrect." })).toBeVisible();
  });

  test("sign-in opens the workspace of the active organization; tokens stay httpOnly", async ({ page }) => {
    await page.goto("/fr/login");
    await page.getByLabel("Adresse e-mail").fill("cp@demo.cm");
    await page.getByLabel("Mot de passe").fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(new RegExp(`/fr/workspace/${ORG_SAWA}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tableau de bord du chef de projet");
    const cookies = await page.context().cookies();
    for (const name of ["ce_at", "ce_rt"]) expect(cookies.find((c) => c.name === name)?.httpOnly).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("ce_at");
  });

  test("two-step sign-in with an e-mail code", async ({ page }) => {
    await page.goto("/fr/login");
    await page.getByLabel("Adresse e-mail").fill("mfa@demo.cm");
    await page.getByLabel("Mot de passe").fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("heading", { name: "Vérification en deux étapes" })).toBeVisible();
    await page.getByRole("button", { name: "Renvoyer le code" }).click();
    await expect(page.getByRole("status")).toHaveText("Un nouveau code a été envoyé.");
    await page.getByLabel("Code de vérification").fill("000000");
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Code de vérification incorrect." })).toBeVisible();
    await page.getByLabel("Code de vérification").fill("123456");
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page).toHaveURL(/\/fr\/workspace\//);
  });

  test("protected pages redirect to sign-in and come back after it", async ({ page }) => {
    await page.goto("/fr/account/profile");
    await expect(page).toHaveURL(/\/fr\/login\?next=%2Ffr%2Faccount%2Fprofile/);
    await page.getByLabel("Adresse e-mail").fill("cp@demo.cm");
    await page.getByLabel("Mot de passe").fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/fr\/account\/profile$/);
  });

  test("an external next parameter is ignored (no open redirect)", async ({ page }) => {
    await page.goto("/fr/login?next=//evil.example.com");
    await page.getByLabel("Adresse e-mail").fill("cp@demo.cm");
    await page.getByLabel("Mot de passe").fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/localhost:\d+\/fr\/workspace/);
  });

  test("sign-out clears the session", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto("/fr/account");
    await page.getByRole("button", { name: "Chantal Mbarga" }).click();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page).toHaveURL(/\/fr\/login/);
    await page.goto("/fr/account");
    await expect(page).toHaveURL(/\/fr\/login/);
  });

  test("BFF rejects cross-site and header-less unsafe requests", async ({ page }) => {
    const noHeader = await page.request.post("/api/session/login", { data: { email: "cp@demo.cm", password: PASSWORD } });
    expect(noHeader.status()).toBe(403);
    const crossSite = await page.request.post("/api/session/login", { headers: { "x-ce-csrf": "1", origin: "https://evil.example.com" }, data: { email: "cp@demo.cm", password: PASSWORD } });
    expect(crossSite.status()).toBe(403);
    const outside = await page.request.get("/api/bff/__mock/health");
    expect(outside.status()).toBe(404);
  });

  test("registration validates on the client and shows server field errors", async ({ page }) => {
    await page.goto("/fr/register");
    await expectAccessible(page, "register");
    await page.getByLabel("Adresse e-mail").fill("taken@demo.cm");
    await page.getByLabel("Mot de passe", { exact: true }).fill("Long-enough-pass1");
    await page.getByLabel("Confirmer le mot de passe").fill("different");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Les mots de passe ne correspondent pas.")).toBeVisible();
    await expect(page.getByText("Vous devez accepter les conditions.")).toBeVisible();
    await page.getByLabel("Confirmer le mot de passe").fill("Long-enough-pass1");
    await page.getByLabel(/J'accepte le CLUF/).check();
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Un compte existe déjà avec cette adresse.")).toBeVisible();
    await page.getByLabel("Adresse e-mail").fill("nouveau@demo.cm");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Un lien de confirmation a été envoyé à nouveau@demo.cm.")).toBeVisible();
  });

  test("e-mail verification and password reset", async ({ page }) => {
    await page.goto("/fr/verify-email?token=good-token");
    await expect(page.getByText("Adresse e-mail confirmée.")).toBeVisible();
    await page.goto("/fr/verify-email?token=bad");
    await expect(page.getByText("Le lien est invalide ou a expiré.")).toBeVisible();
    await page.goto("/fr/reset-password");
    await page.getByLabel("Adresse e-mail").fill("cp@demo.cm");
    await page.getByRole("button", { name: "Envoyer le lien" }).click();
    await expect(page.getByRole("status")).toContainText("Si un compte existe");
    await page.goto("/fr/reset-password/confirm?token=good-token");
    await page.getByLabel("Nouveau mot de passe").fill("Another-Passw0rd!");
    await page.getByLabel("Confirmer le mot de passe").fill("Another-Passw0rd!");
    await page.getByRole("button", { name: "Modifier le mot de passe" }).click();
    await expect(page.getByText("Mot de passe modifié.")).toBeVisible();
    await expectAccessible(page, "reset confirm");
  });
});
