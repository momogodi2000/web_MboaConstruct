import { expect, expectAccessible, MOCK, mockSession, mutateWorld, ORG_SAWA, signIn, test } from "../support/fixtures";

const base = `/fr/workspace/${ORG_SAWA}/operations`;
const PROJECT_B = "aaaaaaaa-0000-4000-8000-000000000002";

test.describe("Phase E — professional operational workspaces", () => {
  test("site technician: task progress, daily report and incident", async ({ page }) => {
    await signIn(page, "tec@demo.cm");
    await page.goto(`${base}/tasks`);
    const nav = page.getByRole("navigation").filter({ hasText: "Opérations" }).first();
    for (const name of ["Tâches", "Journal de chantier", "Qualité"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Suivi financier" })).toHaveCount(0);
    const table = page.getByRole("table", { name: "Tâches" });
    await table.getByRole("button", { name: "En cours : Ferraillage poteaux R+3" }).click();
    await expect(page.getByRole("status").filter({ hasText: "« Ferraillage poteaux R+3 » passe à « En cours »." })).toBeVisible();
    await expect(table.getByRole("row").filter({ hasText: "Ferraillage poteaux R+3" })).toContainText("En cours");
    await expectAccessible(page, "technician tasks");

    await page.goto(`${base}/site`);
    const reports = page.getByRole("table", { name: "Rapports journaliers" });
    await expect(reports.getByText("RJ-2026-120")).toBeVisible(); // data loaded: the forms are hydrated
    const form = page.getByRole("form", { name: "Nouveau rapport journalier" });
    await form.getByLabel("Date").fill("2026-11-02");
    await form.getByLabel("Météo").selectOption("RAINY");
    await form.getByLabel("Travaux réalisés").fill("Ferraillage poteaux R+3, 6 compagnons.");
    await form.getByLabel("Difficultés rencontrées").fill("Pluie de 10 h à 12 h.");
    await form.getByRole("button", { name: "Créer le rapport" }).click();
    await expect(page.getByRole("status").filter({ hasText: "créé en brouillon" })).toBeVisible();
    const draft = reports.getByRole("row").filter({ hasText: "Pluie" }).filter({ hasText: "Brouillon" });
    await draft.getByRole("button", { name: /^Soumettre le rapport/ }).click();
    await expect(page.getByRole("status").filter({ hasText: /Rapport RJ-[\d-]+ mis à jour\./ })).toBeVisible();

    const inc = page.getByRole("form", { name: "Déclarer un incident" });
    await inc.getByLabel("Type").selectOption("accident");
    await inc.getByLabel("Gravité").selectOption("HIGH");
    await inc.getByLabel("Description").fill("Coupure à la main, ouvrier ferrailleur.");
    await inc.getByLabel("Mesures immédiates").fill("Soins sur place, gants changés.");
    await inc.getByRole("button", { name: "Déclarer l'incident" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Incident déclaré" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Incidents HSE" }).getByText("Coupure à la main, ouvrier ferrailleur.")).toBeVisible();
    await expectAccessible(page, "site diary");
  });

  test("project manager: report review, task creation, large schedule paging", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${base}/site`);
    const reports = page.getByRole("table", { name: "Rapports journaliers" });
    await reports.getByRole("button", { name: "Rejeter le rapport RJ-2026-119" }).click();
    const dialog = page.getByRole("dialog", { name: "Rejeter le rapport RJ-2026-119" });
    await dialog.getByLabel("Motif du rejet").fill("Effectifs non renseignés.");
    await expectAccessible(page, "reject dialog");
    await dialog.getByRole("button", { name: "Rejeter" }).click();
    await expect(reports.getByRole("row").filter({ hasText: "RJ-2026-119" })).toContainText("Rejeté");

    await page.goto(`${base}/tasks`);
    await expect(page.getByRole("table", { name: "Tâches" }).getByText("Coulage dalle R+2")).toBeVisible();
    await page.getByLabel(/^Tâche/).fill("Pose menuiseries aluminium");
    await page.getByLabel("Début prévu").fill("2027-01-05");
    await page.getByLabel("Fin prévue").fill("2027-01-20");
    await page.getByLabel("Responsable").selectOption("u-tec");
    await page.getByRole("button", { name: "Créer la tâche" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Tâche « Pose menuiseries aluminium » créée." })).toBeVisible();
    await expect(page.getByRole("table", { name: "Tâches" }).getByRole("row").filter({ hasText: "Pose menuiseries aluminium" })).toContainText("Thierry Abena");
    await expectAccessible(page, "project manager tasks");

    await page.goto(`${base}/tasks?project=${PROJECT_B}`);
    const big = page.getByRole("table", { name: "Tâches" });
    await expect(big.getByRole("row")).toHaveCount(26);
    await page.getByRole("navigation", { name: "Page" }).getByRole("button", { name: "Suivant" }).click();
    await expect(page.getByText("Page 2")).toBeVisible();
    await expect(big.getByRole("row")).toHaveCount(26);
  });

  test("engineer: corrective action and resolution of non-conformities", async ({ page }) => {
    await signIn(page, "ing@demo.cm");
    await page.goto(`${base}/quality`);
    const table = page.getByRole("table", { name: "Non-conformités" });
    await table.getByRole("button", { name: "Lever la non-conformité NC-2026-006" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Non-conformité NC-2026-006 levée." })).toBeVisible();
    await expect(table.getByRole("button", { name: "Lever la non-conformité NC-2026-007" })).toHaveCount(0);
    await table.getByRole("button", { name: "Ajouter une action à NC-2026-007" }).click();
    const dialog = page.getByRole("dialog", { name: "Action corrective pour NC-2026-007" });
    await dialog.getByLabel("Action à mener").fill("Contrôle d'enrobage au pachomètre");
    await dialog.getByLabel("Échéance de l'action").fill("2026-12-20");
    await expectAccessible(page, "corrective action dialog");
    await dialog.getByRole("button", { name: "Ajouter une action" }).click();
    await expect(table.getByText("Contrôle d'enrobage au pachomètre · à faire")).toBeVisible();
    await expectAccessible(page, "quality");
  });

  test("finance officer: budget follow-up, retention, read-only expense journal", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(`${base}/finance`);
    await expect(page.getByText("850 000 000 XAF")).toBeVisible();
    await expect(page.getByText("82,6 % du budget consommé")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Seuil de 80 % du budget dépassé." })).toBeVisible();
    const journal = page.getByRole("table", { name: "Journal des dépenses" });
    await expect(journal.getByText("Location grue mobile (3 jours)")).toBeVisible();
    await expect(journal.getByRole("button", { name: /^Approuver/ })).toHaveCount(0);
    await expectAccessible(page, "finance follow-up");
  });

  test("document controller: approval circuit with If-Match, a concurrent decision is a conflict", async ({ page }) => {
    await signIn(page, "doc@demo.cm");
    await page.goto(`${base}/circuits`);
    await expect(page.getByRole("option", { name: /Note de calcul fondations/ })).toBeAttached();
    await expect(page.getByRole("option", { name: /Dorothée Ekambi/ }).first()).toBeAttached();
    await page.getByLabel("Document").selectOption("doc-4");
    await page.getByLabel("Approbateur de l'étape 1").selectOption("u-doc");
    await page.getByRole("button", { name: "Ajouter une étape" }).click();
    await page.getByLabel("Approbateur de l'étape 2").selectOption("u-cp");
    await page.getByRole("button", { name: "Lancer le circuit" }).click();
    const steps = page.getByRole("table", { name: /Étapes du circuit/ });
    await expect(steps.getByText("cp@demo.cm")).toBeVisible();
    await expectAccessible(page, "circuit started");

    // Simulate a decision recorded meanwhile from the desktop app: the step version moves on.
    const sid = await mockSession(page);
    const world = (await (await page.request.get(`${MOCK}/__mock/world/${sid}`)).json()) as { data: { rows: { workflows: { id: string; steps: { version: number }[] }[] } } };
    const wf = world.data.rows.workflows[0]!;
    await mutateWorld(page, { op: "patch", key: "rows.workflows", match: { id: wf.id }, value: { steps: wf.steps.map((s, i) => (i === 0 ? { ...s, version: s.version + 1 } : s)) } });
    await page.getByRole("button", { name: "Approuver l'étape" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Modification concurrente" })).toBeVisible();
    await expect(steps.getByRole("row").nth(1)).toContainText("En attente");
    await expectAccessible(page, "circuit conflict");
  });

  test("English locale", async ({ page }) => {
    await signIn(page, "ing@demo.cm");
    await page.goto(`/en/workspace/${ORG_SAWA}/operations/quality`);
    await expect(page.getByRole("heading", { level: 1, name: "Non-conformities" })).toBeVisible();
    await expectAccessible(page, "quality en");
  });
});
