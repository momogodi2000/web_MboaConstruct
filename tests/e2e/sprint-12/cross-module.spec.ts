import { type Page } from "@playwright/test";
import { expect, expectAccessible, MOCK, mockSession, mutateWorld, ORG_SAWA, PROJECT_A, signIn, test } from "../support/fixtures";

/**
 * Sprint 12 (web part): cross-module journeys and shared-data scenarios with the desktop app.
 * The desktop is simulated by editing the signed-in session's mock world (/__mock/world/{sid}),
 * exactly the records the Django API would return to both clients; reading the world back
 * shows what the desktop app would see after a web action.
 */
const ws = `/fr/workspace/${ORG_SAWA}`;
type World = { rows: Record<string, Record<string, unknown>[]>; notifications: Record<string, unknown>[] };

async function world(page: Page): Promise<World> {
  const sid = await mockSession(page);
  return ((await (await page.request.get(`${MOCK}/__mock/world/${sid}`)).json()) as { data: World }).data;
}

test.describe("Sprint 12 — cross-module journeys (web)", () => {
  test("project manager walks every module from the navigation, one session, no dead end", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(ws);
    const visits: [string, string, string][] = [
      ["Opérations", "Tâches", "Tâches du projet"],
      ["Opérations", "Journal de chantier", "Journal de chantier"],
      ["Opérations", "Qualité", "Non-conformités"],
      ["Opérations", "Suivi financier", "Suivi financier du projet"],
      ["Opérations", "Circuits de validation", "Circuits de validation"],
      ["Pilotage et analyses", "Tableaux de bord", "Tableaux de bord"],
      ["Pilotage et analyses", "Analyses IA", "Analyses IA"],
      ["Pilotage et analyses", "Maquette BIM", "Maquette BIM"],
      ["Pilotage et analyses", "Personnel", "Personnel"],
      ["Pilotage et analyses", "Conformité", "Conformité des marchés"],
      ["Collaboration", "Documents", "Documents du projet"],
      ["Collaboration", "Factures et situations", "Factures"],
    ];
    for (const [section, link, heading] of visits) {
      const nav = page.getByRole("navigation").filter({ hasText: section }).first();
      await nav.getByRole("link", { name: link, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    }
    await expectAccessible(page, "journey end");
  });

  test("a task created on the desktop is progressed on the web; the desktop reads the new status", async ({ page }) => {
    await signIn(page, "tec@demo.cm");
    await page.goto(`${ws}/operations/tasks`);
    const table = page.getByRole("table", { name: "Tâches" });
    await expect(table.getByText("Coulage dalle R+2")).toBeVisible();
    await mutateWorld(page, {
      op: "push",
      key: "rows.tasks",
      value: {
        id: "tk-desk", project: PROJECT_A, name: "Pose garde-corps R+4", description: "", status: "todo", priority: "high",
        planned_start: "2026-11-01", planned_end: "2026-11-03", completion_percent: "0.00", assigned_to: "u-tec", assigned_to_name: "Thierry Abena",
        created_at: "2026-12-01T08:00:00Z", updated_at: "2026-12-01T08:00:00Z",
      },
    });
    await page.reload();
    await table.getByRole("button", { name: "En cours : Pose garde-corps R+4" }).click();
    await expect(table.getByRole("row").filter({ hasText: "Pose garde-corps R+4" })).toContainText("En cours");
    await expect.poll(async () => (await world(page)).rows.tasks!.find((t) => t.id === "tk-desk")!.status).toBe("in_progress");
  });

  test("site diary: a desktop approval shows on the web; a web incident is shared data", async ({ page }) => {
    await signIn(page, "tec@demo.cm");
    await page.goto(`${ws}/operations/site`);
    const reports = page.getByRole("table", { name: "Rapports journaliers" });
    await expect(reports.getByRole("row").filter({ hasText: "RJ-2026-119" })).toContainText("Soumis");
    await mutateWorld(page, { op: "patch", key: "rows.daily-reports", match: { report_number: "RJ-2026-119" }, value: { status: "APPROVED" } });
    await page.reload();
    await expect(reports.getByRole("row").filter({ hasText: "RJ-2026-119" })).toContainText("Approuvé");
    const inc = page.getByRole("form", { name: "Déclarer un incident" });
    await inc.getByLabel("Description").fill("Échafaudage instable façade nord.");
    await inc.getByRole("button", { name: "Déclarer l'incident" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Incident déclaré" })).toBeVisible();
    expect((await world(page)).rows.incidents!.some((i) => i.description === "Échafaudage instable façade nord.")).toBe(true);
  });

  test("an expense approved on the desktop (desktop-exclusive) is shown approved on the web journal", async ({ page }) => {
    await signIn(page, "fin@demo.cm");
    await page.goto(`${ws}/operations/finance`);
    const journal = page.getByRole("table", { name: "Journal des dépenses" });
    await expect(journal.getByRole("row").filter({ hasText: "Gardiennage décembre" })).toContainText("En attente");
    await mutateWorld(page, { op: "patch", key: "rows.expenses", match: { id: "ex-3" }, value: { status: "approved", approved_by: "u-cp" } });
    await page.reload();
    await expect(journal.getByRole("row").filter({ hasText: "Gardiennage décembre" })).toContainText("Approuvée");
  });

  test("leave entered on the desktop is granted on the web; the desktop sees who decided", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${ws}/insights/hr`);
    const leave = page.getByRole("table", { name: "Demandes de congé" });
    await expect(leave.getByRole("row").filter({ hasText: "Jean Mballa" })).toBeVisible();
    await mutateWorld(page, { op: "push", key: "rows.leave", value: { id: "lv-desk", worker_id: "w-2", organization: ORG_SAWA, leave_type: "UNPAID", start_date: "2027-01-04", end_date: "2027-01-08", reason: "Saisi au bureau", status: "PENDING", approved_by: null, approved_at: null } });
    await page.reload();
    await leave.getByRole("button", { name: "Accorder le congé de Paul Etoa" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Congé de Paul Etoa accordé." })).toBeVisible();
    expect((await world(page)).rows.leave!.find((l) => l.id === "lv-desk")).toMatchObject({ status: "APPROVED", approved_by: "u-cp" });
  });

  test("compliance: a desktop decision updates the web progress; a web decision is read back", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(`${ws}/insights/compliance`);
    await expect(page.getByText("1 exigence(s) obligatoire(s) traitée(s) sur 3.")).toBeVisible();
    const cl = (await world(page)).rows.checklists![0]!;
    const items = (cl.items as Record<string, unknown>[]).map((i) => (i.id === "ci-3" ? { ...i, status: "COMPLIANT" } : i));
    await mutateWorld(page, { op: "patch", key: "rows.checklists", match: { id: "cl-1" }, value: { items } });
    await page.reload();
    await expect(page.getByText("2 exigence(s) obligatoire(s) traitée(s) sur 3.")).toBeVisible();
    await page.getByLabel("Statut de l'exigence Procès-verbal de réception signé").selectOption("COMPLIANT");
    await expect(page.getByText("3 exigence(s) obligatoire(s) traitée(s) sur 3.")).toBeVisible();
    expect((await world(page)).rows.checklists![0]!.status).toBe("COMPLETED");
  });

  test("a notification raised by a desktop action reaches the web bell and list", async ({ page }) => {
    await signIn(page, "cp@demo.cm");
    await page.goto(ws);
    await expect(page.getByRole("link", { name: "Notifications : 2 non lues" })).toBeVisible();
    await mutateWorld(page, {
      op: "push",
      key: "notifications",
      value: { id: "n-desk", owner: "*", notification_type: "TASK_ASSIGNED", title: "Tâche affectée depuis le bureau", message: "Pose garde-corps R+4", is_read: false, priority: "NORMAL", action_url: `/fr/workspace/${ORG_SAWA}/operations/tasks`, created_at: new Date().toISOString(), organization: ORG_SAWA },
    });
    await page.reload();
    await expect(page.getByRole("link", { name: "Notifications : 3 non lues" })).toBeVisible();
    await page.goto(`${ws}/notifications`);
    await expect(page.getByText("Tâche affectée depuis le bureau")).toBeVisible();
  });
});
