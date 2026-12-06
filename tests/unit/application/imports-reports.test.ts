import { describe, expect, it } from "vitest";
import { setup } from "../harness";

const ORG = "11111111-1111-4111-8111-111111111111";
const PROJECT_A = "aaaaaaaa-0000-4000-8000-000000000001";
const csv = (text: string, name = "taches.csv") => new File([text], name, { type: "text/csv" });

describe("import use cases", () => {
  it("checks the file and the project before uploading, then validates and imports", async () => {
    const h = setup({ email: "ing@demo.cm" });
    const templates = await h.container.imports.templates(ORG);
    const tasks = templates.find((t) => t.kind === "TASKS")!;
    expect(tasks).toMatchObject({ needsProject: true, maxBytes: 5 * 1024 * 1024, formats: ["csv", "xlsx"] });
    const before = h.calls.length;
    await expect(h.container.imports.upload(ORG, tasks, csv("x", "taches.xls"), PROJECT_A)).rejects.toMatchObject({ kind: "validation" });
    await expect(h.container.imports.upload(ORG, tasks, csv("Nom;Début;Fin\nA;2026-01-01;2026-01-02"), null)).rejects.toMatchObject({ fieldErrors: [{ field: "project" }] });
    expect(h.calls.length).toBe(before);
    const job = await h.container.imports.upload(ORG, tasks, csv("Nom;Début;Fin\nCoffrage;2026-01-05;2026-01-09\n;2026-01-10;2026-01-12\nFerraillage;2026-01-12;2026-01-15\n"), PROJECT_A);
    expect(job).toMatchObject({ status: "VALIDATING", rowsTotal: 3, rowsValid: 2, rowsInvalid: 1, projectId: PROJECT_A });
    expect(job.issues[0]).toMatchObject({ row: 3, column: "Nom" });
    const upload = h.calls.at(-1)!;
    expect(upload.body).toMatchObject({ organization: ORG, kind: "TASKS", project: PROJECT_A, file: { name: "taches.csv" } });
    expect((await h.container.imports.job(ORG, job.id)).status).toBe("VALIDATED");
    expect((await h.container.imports.confirm(ORG, job.id)).status).toBe("IMPORTING");
    expect(await h.container.imports.job(ORG, job.id)).toMatchObject({ status: "COMPLETED", rowsImported: 2 });
    const history = await h.container.imports.jobs(ORG, 1);
    expect(history.items.map((j) => j.id)).toEqual([job.id]);
    expect(history.items[0]!.createdByName).toBe("Inès Ngono");
  });

  it("a cancelled import imports nothing; roles without import rights are refused", async () => {
    const h = setup({ email: "fin@demo.cm" });
    const suppliers = (await h.container.imports.templates(ORG)).find((t) => t.kind === "SUPPLIERS")!;
    const job = await h.container.imports.upload(ORG, suppliers, csv("Raison sociale;Ville\nAciéries;Douala", "f.csv"), null);
    expect(job.projectId).toBeNull();
    expect((await h.container.imports.cancel(ORG, job.id)).status).toBe("CANCELLED");
    await expect(h.container.imports.confirm(ORG, job.id)).rejects.toMatchObject({ status: 409 });
    const tec = setup({ email: "tec@demo.cm" });
    await expect(tec.container.imports.templates(ORG)).rejects.toMatchObject({ status: 403 });
  });
});

describe("report use cases (contract endpoints)", () => {
  it("requests an export with the dataset, format, language and project, then downloads it", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const job = await h.container.reports.requestExport(ORG, { dataset: "project_tasks", format: "csv", language: "en", projectId: PROJECT_A });
    expect(h.calls.at(-1)).toMatchObject({ method: "POST", path: "/api/v1/reports/export/", body: { organization: ORG, report_type: "project_tasks", parameters: { format: "csv", language: "en", project: PROJECT_A } } });
    expect(job).toMatchObject({ status: "QUEUED", format: "csv", projectId: PROJECT_A });
    expect((await h.container.reports.exportJob(job.id)).status).toBe("PROCESSING");
    const done = await h.container.reports.exportJob(job.id);
    expect(done).toMatchObject({ status: "COMPLETED", fileSizeBytes: 18_432 });
    const blob = await h.container.reports.download(job.id);
    expect(await blob.text()).toBe("export project_tasks");
  });

  it("creates, pauses and deletes scheduled reports; validation happens before the call", async () => {
    const h = setup({ email: "fin@demo.cm" });
    const list = await h.container.reports.schedules(1);
    expect(list.items.map((s) => s.name)).toEqual(["Rapport mensuel de direction"]);
    const before = h.calls.length;
    await expect(h.container.reports.createSchedule(ORG, { name: "Hebdo", projectId: null, frequency: "WEEKLY", language: "fr", recipients: ["pas-valide"], isActive: true })).rejects.toMatchObject({ kind: "validation" });
    expect(h.calls.length).toBe(before);
    const created = await h.container.reports.createSchedule(ORG, { name: "  Hebdo chantier  ", projectId: PROJECT_A, frequency: "WEEKLY", language: "fr", recipients: ["a@btpsawa.cm"], isActive: true });
    expect(created).toMatchObject({ name: "Hebdo chantier", organizationId: ORG, projectId: PROJECT_A, recipients: ["a@btpsawa.cm"], isActive: true });
    expect((await h.container.reports.setActive(created.id, false)).isActive).toBe(false);
    expect(h.calls.at(-1)).toMatchObject({ method: "PATCH", body: { is_active: false } });
    await h.container.reports.deleteSchedule(created.id);
    expect((await h.container.reports.schedules(1)).items).toHaveLength(1);
  });
});
