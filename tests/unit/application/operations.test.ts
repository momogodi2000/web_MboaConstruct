import { describe, expect, it } from "vitest";
import { operationsUseCases } from "@/application/operations/use-cases";
import { createApiClient } from "@/infrastructure/api/client";
import { HttpOperationsRepository, toReport } from "@/infrastructure/repositories/operations-repository";
import { seed } from "../../e2e/mock-api/world.ts";
import { mockFetch } from "../mock-fetch";

const PA = "aaaaaaaa-0000-4000-8000-000000000001";
const PB = "aaaaaaaa-0000-4000-8000-000000000002";
const TODAY = new Date().toISOString().slice(0, 10);

function ops(email: string, world = seed()) {
  const f = mockFetch(email, world);
  const repo = new HttpOperationsRepository(createApiClient({ baseUrl: "http://api", fetch: f.impl }));
  return { o: operationsUseCases(repo, () => TODAY), f, world };
}

describe("operations: tasks", () => {
  it("lists, filters, searches and pages the project schedule", async () => {
    const { o } = ops("cp@demo.cm");
    const a = await o.tasks(PA, 1);
    expect(a.count).toBe(5);
    expect(a.items[0]).toMatchObject({ name: "Réseaux EU/EV sous-sol", status: "done", completionPercent: 100, assigneeName: "Thierry Abena" });
    expect((await o.tasks(PA, 1, "review")).items.map((t) => t.name)).toEqual(["Contrôle armatures R+2"]);
    expect((await o.tasks(PA, 1, "", " coulage ")).count).toBe(1);
    const big = await o.tasks(PB, 1, "", "", 500);
    expect(big).toMatchObject({ count: 500, hasNext: true });
    expect(big.items).toHaveLength(100); // the API caps page_size at 100
    expect((await o.tasks(PB, 5, "", "", 100)).hasNext).toBe(false);
    expect((await o.tasks(PB, 1, "", "", 0)).items).toHaveLength(1);
  });

  it("creates a task and moves a status (body {status}, contract gap)", async () => {
    const { o, f } = ops("cp@demo.cm");
    await expect(o.createTask(PA, { name: " ", priority: "medium", plannedStart: "", plannedEnd: "", assigneeId: "" })).rejects.toMatchObject({ kind: "validation" });
    await expect(o.createTask(PA, { name: "Pose menuiseries", priority: "high", plannedStart: "2027-01-10", plannedEnd: "2027-01-05", assigneeId: "" })).rejects.toMatchObject({
      fieldErrors: [{ field: "planned_end", message: "end_before_start" }],
    });
    await o.createTask(PA, { name: " Pose menuiseries ", priority: "high", plannedStart: "2027-01-05", plannedEnd: "2027-01-10", assigneeId: "u-tec" });
    expect(f.calls.at(-1)?.body).toMatchObject({ name: "Pose menuiseries", assigned_to: "u-tec", planned_start: "2027-01-05" });
    const t = (await o.tasks(PA, 1, "todo", "menuiseries")).items[0]!;
    expect(t.assigneeName).toBe("Thierry Abena");
    await o.setTaskStatus(t, "in_progress");
    expect(f.calls.at(-1)?.body).toEqual({ status: "in_progress" });
    expect((await o.tasks(PA, 1, "in_progress", "menuiseries")).count).toBe(1);
  });

  it("guests do not reach projects that are not shared with them; members list maps roles", async () => {
    await expect(ops("cli@demo.cm").o.tasks(PB, 1)).rejects.toMatchObject({ kind: "not_found" });
    const m = await ops("doc@demo.cm").o.members(PA);
    expect(m.map((x) => x.role)).toEqual(["CP", "ING", "FIN", "DOC", "TEC"]);
    expect(m[4]).toMatchObject({ userId: "u-tec", name: "Thierry Abena", email: "tec@demo.cm" });
  });
});

describe("operations: site diary, incidents, quality", () => {
  it("technician writes and submits a daily report; the contractor rejects then approves", async () => {
    const world = seed();
    const tec = ops("tec@demo.cm", world).o;
    await expect(tec.createReport(PA, { date: "2099-01-01", weather: "CLEAR", worksSummary: "x", problems: "" })).rejects.toMatchObject({ fieldErrors: [{ field: "report_date", message: "future_date" }] });
    await expect(tec.createReport(PA, { date: "x", weather: "CLEAR", worksSummary: " ", problems: "" })).rejects.toMatchObject({ kind: "validation" });
    await expect(tec.createReport(PA, { date: TODAY, weather: "CLEAR", worksSummary: "Coffrage", problems: "" })).rejects.toMatchObject({ kind: "validation", fieldErrors: [{ field: "report_date" }] });
    const r = await tec.createReport(PA, { date: "2026-11-02", weather: "RAINY", worksSummary: " Ferraillage R+3 ", problems: "Pluie 2 h" });
    expect(r).toMatchObject({ date: "2026-11-02", status: "DRAFT", weather: "RAINY" });
    const sub = await tec.submitReport(PA, r);
    expect(sub.status).toBe("SUBMITTED");
    const cp = ops("cp@demo.cm", world).o;
    await expect(cp.rejectReport(PA, sub, " ")).rejects.toMatchObject({ fieldErrors: [{ field: "reason" }] });
    expect((await cp.rejectReport(PA, sub, "Effectifs manquants")).status).toBe("REJECTED");
    await expect(cp.approveReport(PA, sub)).rejects.toMatchObject({ kind: "validation" });
    const again = await tec.submitReport(PA, sub);
    expect((await cp.approveReport(PA, again)).status).toBe("APPROVED");
    expect((await cp.reports(PA, 1)).items[0]).toMatchObject({ number: expect.stringMatching(/^RJ-/) });
  });

  it("maps a create response without id or status defensively", () => {
    expect(toReport({ report_date: "2026-12-01" } as never)).toEqual({ id: "", number: "", date: "2026-12-01", status: "DRAFT", weather: null });
  });

  it("declares an incident (M4-17); a finance officer cannot", async () => {
    const { o } = ops("tec@demo.cm");
    await expect(o.declareIncident(PA, { date: TODAY, type: "accident", severity: "HIGH", description: " ", immediateActions: "" })).rejects.toMatchObject({ kind: "validation" });
    await expect(o.declareIncident(PA, { date: "2099-01-01", type: "accident", severity: "HIGH", description: "x", immediateActions: "" })).rejects.toMatchObject({ kind: "validation" });
    const i = await o.declareIncident(PA, { date: TODAY, type: "accident", severity: "HIGH", description: " Coupure main ", immediateActions: "Soins sur place" });
    expect(i).toMatchObject({ type: "accident", severity: "HIGH", description: "Coupure main", isResolved: false });
    expect((await o.incidents(PA, 1)).count).toBe(2);
    await expect(ops("fin@demo.cm").o.declareIncident(PA, { date: TODAY, type: "other", severity: "LOW", description: "x", immediateActions: "" })).rejects.toMatchObject({ kind: "denied", denial: "permission" });
  });

  it("non-conformities: declare, corrective action, resolve only when actions are done", async () => {
    const { o } = ops("ing@demo.cm");
    const list = await o.nonConformities(PA, 1);
    const [nc1, nc2] = list.items;
    expect(nc1).toMatchObject({ number: "NC-2026-007", severity: "MAJOR", actions: [{ status: "PENDING" }] });
    await expect(o.resolveNc(PA, nc1!)).rejects.toMatchObject({ kind: "validation" });
    expect((await o.resolveNc(PA, nc2!)).status).toBe("resolved");
    await expect(o.declareNc(PA, { title: "", description: "", severity: "MINOR", location: "" })).rejects.toMatchObject({ kind: "validation" });
    const created = await o.declareNc(PA, { title: " Fissure voile V3 ", description: "Fissure de retrait", severity: "MAJOR", location: " R+1 " });
    expect(created).toMatchObject({ title: "Fissure voile V3", status: "open", location: "R+1" });
    await expect(o.addCorrectiveAction(PA, created, " ", "")).rejects.toMatchObject({ kind: "validation" });
    await expect(o.addCorrectiveAction(PA, created, "Injection", "demain")).rejects.toMatchObject({ kind: "validation" });
    await o.addCorrectiveAction(PA, created, "Injection résine", "2026-12-20");
    expect((await o.nonConformities(PA, 1)).items[0]).toMatchObject({ status: "in_progress", actions: [{ description: "Injection résine", dueDate: "2026-12-20" }] });
  });
});

describe("operations: finance follow-up and document circuits", () => {
  it("finance overview reads untyped budget, summary and retention payloads", async () => {
    const { o, f } = ops("fin@demo.cm");
    const ov = await o.financeOverview(PA, true);
    expect(ov.budget).toEqual({
      total: { amount: "850000000.00", currency: "XAF" },
      committed: { amount: "610000000.00", currency: "XAF" },
      actual: { amount: "702500000.00", currency: "XAF" },
      remaining: { amount: "147500000.00", currency: "XAF" },
    });
    expect(ov.invoicing.outstanding.amount).toBe("6300000.00");
    expect(ov.retention?.withheld.amount).toBe("150000.00");
    const calls = f.calls.length;
    expect((await o.financeOverview(PA, false)).retention).toBeNull();
    expect(f.calls.length - calls).toBe(2);
    await expect(ops("tec@demo.cm").o.financeOverview(PA, false)).rejects.toMatchObject({ kind: "denied" });
  });

  it("expenses journal is read-only on the web (M6-12 web_mode read): approval is desktop-exclusive", async () => {
    const { o } = ops("fin@demo.cm");
    const pending = await o.expenses(PA, 1, "pending");
    expect(pending.items.map((e) => e.description)).toEqual(["Location grue mobile (3 jours)", "Gardiennage décembre"]);
    expect(pending.items[0]).toMatchObject({ amount: { amount: "1350000.00", currency: "XAF" }, payee: "Cameroun Levage SARL", category: "Location matériel" });
    await expect(o.approveExpense(pending.items[0]!)).rejects.toMatchObject({ kind: "denied", denial: "desktop_exclusive" });
    expect((await o.expenses(PA, 1)).count).toBe(3);
    expect((await o.expenses("unknown", 1)).count).toBe(0);
  });

  it("document circuit: start, review with If-Match, stale version is a conflict", async () => {
    const world = seed();
    const { o, f } = ops("doc@demo.cm", world);
    await expect(o.startCircuit("", [])).rejects.toMatchObject({ fieldErrors: [{ field: "document" }, { field: "steps" }] });
    await expect(o.startCircuit("doc-4", ["u-doc", "u-doc"])).rejects.toMatchObject({ fieldErrors: [{ message: "duplicate_approver" }] });
    const wf = await o.startCircuit("doc-4", ["u-doc", "", "u-cp"]);
    expect(f.calls.at(-1)?.body).toEqual({ steps: [{ step_number: 1, approver_id: "u-doc" }, { step_number: 2, approver_id: "u-cp" }] });
    expect(wf).toMatchObject({ status: "ACTIVE", steps: [{ number: 1, approverEmail: "doc@demo.cm", status: "PENDING", version: 1 }, { number: 2, approverId: "u-cp" }] });
    const step = wf.steps[0]!;
    await expect(o.reviewStep(step, "rejected", " ")).rejects.toMatchObject({ fieldErrors: [{ field: "comments" }] });
    // Another session changed the step: the stale copy is refused, nothing is overwritten.
    (world.rows.workflows![0]!.steps as { version: number }[])[0]!.version = 3;
    await expect(o.reviewStep(step, "approved", "")).rejects.toMatchObject({ kind: "conflict", currentVersion: 3 });
    const fresh = await o.reviewStep({ ...step, version: 3 }, "approved", " Conforme ");
    expect(f.calls.at(-1)?.headers.get("if-match")).toBe('"3"');
    expect(fresh).toMatchObject({ status: "APPROVED", comments: "Conforme", version: 4 });
    // The second step belongs to the contractor: the document controller cannot decide it.
    await expect(o.reviewStep(wf.steps[1]!, "approved", "")).rejects.toMatchObject({ kind: "not_found" });
    const cp = ops("cp@demo.cm", world).o;
    expect(await cp.reviewStep(wf.steps[1]!, "rejected", "Indice B manquant")).toMatchObject({ status: "REJECTED" });
    expect(world.rows.workflows![0]!.status).toBe("CANCELLED");
  });
});
