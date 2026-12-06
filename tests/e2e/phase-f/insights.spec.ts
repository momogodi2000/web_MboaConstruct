import { expect, expectAccessible, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}/insights`;

test.describe("Phase F — advanced capabilities", () => {
  test("project manager: portfolio, project dashboard, S-curve with its table, risk matrix is a plan denial", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/executive`);
    const nav = page.getByRole("navigation").filter({ hasText: "Pilotage et analyses" }).first();
    for (const name of ["Tableaux de bord", "Analyses IA", "Maquette BIM", "Personnel", "Conformité"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    const portfolio = page.getByRole("table", { name: "Projets du portefeuille" });
    await expect(portfolio.getByRole("row").filter({ hasText: "Immeuble R+4 Bonapriso" })).toContainText("En retard");
    await expect(portfolio.getByRole("row").filter({ hasText: "Pont de la Dibamba" })).toContainText("Dans les temps");
    await expect(page.getByText("2 050 000 000 XAF")).toBeVisible();
    await expect(page.getByText("9 jours perdus")).toBeVisible();
    await expect(page.getByRole("img", { name: /Courbe en S/ })).toBeVisible();
    const curve = page.getByRole("table", { name: "Données de la courbe en S" });
    await expect(curve.getByRole("row")).toHaveCount(6);
    await expect(page.getByText(/SPI 0,82 · CPI 0,76/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Non inclus dans votre abonnement" })).toBeVisible();
    await expectAccessible(page, "executive");
  });

  test("project manager: AI anomalies are read-only on the web, delay prediction needs Business", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/ai`);
    const table = page.getByRole("table", { name: "Anomalies budgétaires" });
    await expect(table.getByRole("row").filter({ hasText: "Béton prêt à l'emploi" })).toContainText("Élevée");
    await expect(table.getByRole("row").filter({ hasText: "carburant" })).toContainText("Traitée");
    await expect(page.getByRole("heading", { name: "Disponible dans l'application de bureau" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Non inclus dans votre abonnement" })).toBeVisible();
    await expectAccessible(page, "ai insights");
  });

  test("engineer: light BIM viewer with storey isolation and accessible tables", async ({ page }) => {
    await signIn(page, "ing@demo.cm");
    await page.goto(`${base}/bim`);
    await expect(page.getByLabel("Maquette")).toHaveValue("bf-1");
    const viewer = page.locator("[data-viewer-state]");
    await expect(viewer).toHaveAttribute("data-viewer-state", /^(ready|unsupported)$/);
    const state = await viewer.getAttribute("data-viewer-state");
    test.info().annotations.push({ type: "webgl", description: state ?? "" });
    if (state === "ready") {
      await expect(viewer.locator("canvas")).toHaveCount(1);
      await expect(page.getByRole("button", { name: "Recentrer la vue" })).toBeVisible();
    }
    const storeys = page.getByRole("table", { name: "Éléments par niveau" });
    await expect(storeys.getByRole("row")).toHaveCount(4);
    await page.getByLabel("Isoler un niveau").selectOption("R+1");
    await expect(storeys.getByRole("row")).toHaveCount(2);
    await expect(storeys.getByRole("row").nth(1)).toContainText("7");
    await expect(page.getByRole("img", { name: /R\+1/ })).toBeAttached();
    await expect(page.getByRole("table", { name: "Éléments de la maquette" }).getByText("Poteau R+2 ON")).toBeVisible();
    await expectAccessible(page, "bim");
  });

  test("project manager: qualification expiry alerts, grant and refuse leave", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/hr`);
    const certs = page.getByRole("table", { name: "Qualifications et habilitations" });
    await expect(certs.getByRole("row").filter({ hasText: "CACES grue mobile" })).toContainText("Expire sous 30 jours");
    await expect(certs.getByRole("row").filter({ hasText: "Travail en hauteur" })).toContainText("Expirée");
    await expect(certs.getByRole("row").filter({ hasText: "CACES grue mobile" })).toContainText("Jean Mballa");
    const leave = page.getByRole("table", { name: "Demandes de congé" });
    await leave.getByRole("button", { name: "Accorder le congé de Jean Mballa" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Congé de Jean Mballa accordé." })).toBeVisible();
    await expect(leave.getByRole("row").filter({ hasText: "Jean Mballa" })).toContainText("Accordé");
    await leave.getByRole("button", { name: "Refuser le congé de Samuel Nkodo" }).click();
    const dialog = page.getByRole("dialog", { name: "Refuser le congé de Samuel Nkodo" });
    await dialog.getByRole("button", { name: "Refuser" }).click();
    await expect(dialog.getByText("Champ obligatoire.")).toBeVisible();
    await dialog.getByLabel("Motif du refus").fill("Pic d'activité : coulage de la dalle R+3.");
    await expectAccessible(page, "refuse leave dialog");
    await dialog.getByRole("button", { name: "Refuser" }).click();
    await expect(leave.getByRole("row").filter({ hasText: "Samuel Nkodo" })).toContainText("Refusé");
    await expectAccessible(page, "workforce");
  });

  test("site technician: workforce is read-only for leave decisions, no compliance entry", async ({ page }) => {
    await signIn(page, "tec@demo.cm");
    await page.goto(`${base}/hr`);
    await expect(page.getByRole("table", { name: "Demandes de congé" }).getByRole("row").filter({ hasText: "Jean Mballa" })).toContainText("En attente");
    await expect(page.getByRole("button", { name: /^Accorder le congé/ })).toHaveCount(0);
    const nav = page.getByRole("navigation").filter({ hasText: "Pilotage et analyses" }).first();
    await expect(nav.getByRole("link", { name: "Conformité" })).toHaveCount(0);
    await page.goto(`${base}/compliance`);
    await expect(page.getByRole("heading", { name: "Accès non autorisé" })).toBeVisible();
  });

  test("project manager: compliance checklist decisions and guarantee expiry", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/compliance`);
    await expect(page.getByText("1 exigence(s) obligatoire(s) traitée(s) sur 3.")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "1 exigence obligatoire non conforme." })).toBeVisible();
    await page.getByLabel("Statut de l'exigence Procès-verbal de réception signé").selectOption("COMPLIANT");
    await expect(page.getByRole("status").filter({ hasText: "« Procès-verbal de réception signé » : Conforme." })).toBeVisible();
    await expect(page.getByText("2 exigence(s) obligatoire(s) traitée(s) sur 3.")).toBeVisible();
    const guarantees = page.getByRole("table", { name: "Cautions bancaires" });
    await expect(guarantees.getByRole("row").filter({ hasText: "AFB-2026-114" })).toContainText("Expire sous 30 jours");
    await expect(guarantees.getByRole("row").filter({ hasText: "ECO-SOU-551" })).toContainText("Mainlevée");
    await expectAccessible(page, "compliance");
  });

  test("Web Push service worker shows notifications and never handles the API (caching rules: Sprint 18 spec)", async ({ page }) => {
    const res = await page.request.get("/sw.js");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/javascript/);
    const body = await res.text();
    expect(body).toContain('addEventListener("push"');
    expect(body).toContain('addEventListener("notificationclick"');
    // Since Sprint 18 the worker also serves the offline page and static assets; it must still
    // leave /api/* (BFF, session) to the network. Cache contents: tests/e2e/sprint-18.
    expect(body).toContain('url.pathname.startsWith("/api/")) return;');
  });

  test("English locale", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`/en/workspace/${ORG_SAWA}/insights/executive`);
    await expect(page.getByRole("heading", { level: 1, name: "Dashboards" })).toBeVisible();
    await expect(page.getByRole("table", { name: "S-curve data" })).toBeVisible();
    await expectAccessible(page, "executive en");
  });
});
