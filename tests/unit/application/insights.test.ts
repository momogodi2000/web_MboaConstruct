import { describe, expect, it } from "vitest";
import { insightsUseCases, VIEWER_ELEMENT_LIMIT } from "@/application/insights/use-cases";
import { createApiClient } from "@/infrastructure/api/client";
import { HttpInsightsRepository, toDashboard, toSCurve } from "@/infrastructure/repositories/insights-repository";
import { HttpNotificationRepository } from "@/infrastructure/repositories/notification-repository";
import { seed } from "../../e2e/mock-api/world.ts";
import { mockFetch } from "../mock-fetch";

const ORG = "11111111-1111-4111-8111-111111111111";
const PA = "aaaaaaaa-0000-4000-8000-000000000001";
const PB = "aaaaaaaa-0000-4000-8000-000000000002";

function ins(email: string, world = seed()) {
  const f = mockFetch(email, world);
  const repo = new HttpInsightsRepository(createApiClient({ baseUrl: "http://api", fetch: f.impl }));
  return { i: insightsUseCases(repo), f };
}

describe("insights: executive reporting", () => {
  it("maps portfolio KPIs, the untyped project dashboard and the S-curve", async () => {
    const { i } = ins("cp@demo.cm");
    const k = await i.portfolio(ORG);
    expect(k).toMatchObject({ totalProjects: 2, activeProjects: 1, onTrack: 1, late: 1, overBudget: 0, totalBudget: { amount: "2050000000.00", currency: "XAF" }, utilizationPercent: 40.12 });
    expect(k.projects[0]).toMatchObject({ code: "BNP-01", health: "late", cpi: 0.94, spi: 0.88, variancePercent: -4.2, delayedTasks: 3 });
    const d = await i.projectDashboard(PA);
    expect(d).toMatchObject({ completionPercent: 62.5, tasks: { total: 5, done: 1, inProgress: 2, todo: 2, overdue: 1 }, openNc: 1, daysLost: 9, totalRisks: 4, health: { status: "at_risk", score: 64 } });
    expect((await i.projectDashboard(PB)).health).toBeNull();
    const s = await i.sCurve(PA);
    expect(s.currency).toBe("XAF");
    expect(s.points.at(-1)).toEqual({ date: "2027-06-30", planned: 850000000, earned: null, actual: null });
    expect((await i.sCurve(PB)).points).toEqual([]);
  });

  it("reads untyped payloads defensively", () => {
    expect(toDashboard({})).toEqual({ completionPercent: 0, tasks: { total: 0, done: 0, inProgress: 0, todo: 0, overdue: 0 }, openNc: 0, openIncidents: 0, delayEvents: 0, daysLost: 0, totalRisks: 0, health: null });
    expect(toSCurve({ points: [{ date: "2026-01-01", planned_value: "5", earned_value: "x" }, { nope: 1 }, "bad"] })).toEqual({ currency: "XAF", points: [{ date: "2026-01-01", planned: 5, earned: null, actual: null }] });
  });

  it("a guest or a technician without the portfolio feature gets the API denial", async () => {
    await expect(ins("tec@demo.cm").i.portfolio(ORG)).rejects.toMatchObject({ kind: "denied", denial: "permission" });
  });
});

describe("insights: AI, BIM", () => {
  it("lists anomalies; delay prediction is a plan denial on Professionnel", async () => {
    const { i } = ins("cp@demo.cm");
    const a = await i.anomalies(PA, 1);
    expect(a.items[0]).toMatchObject({ severity: "HIGH", amount: { amount: "18500000.00" }, isResolved: false });
    expect((await i.anomalies(PB, 1)).count).toBe(0);
    await expect(i.delayRisks(PA, 1)).rejects.toMatchObject({ denial: "plan" });
  });

  it("lists IFC models and maps element bounding boxes (null without geometry)", async () => {
    const { i, f } = ins("ing@demo.cm");
    const files = await i.bimFiles();
    expect(files.items.map((x) => [x.id, x.format, x.status])).toEqual([
      ["bf-1", "IFC", "COMPLETED"],
      ["bf-2", "DXF", "COMPLETED"],
      ["bf-3", "IFC", "PROCESSING"],
    ]);
    const all = await i.viewerElements("bf-1");
    expect(f.calls.at(-1)?.path).toBe("/api/v1/bim/files/bf-1/elements/");
    expect(all.count).toBe(23);
    expect(all.items[0]).toMatchObject({ type: "IfcSlab", storey: "RDC", box: { min: [0, 0, 0], max: [20, 12, 0.25] } });
    expect(all.items.at(-1)?.box).toBeNull();
    expect((await i.bimElements("bf-1", 1)).items).toHaveLength(23);
    expect(VIEWER_ELEMENT_LIMIT).toBe(500);
  });
});

describe("insights: BIM viewer paging", () => {
  it("loads up to 500 elements in pages of 100 (the API maximum)", async () => {
    const asked: number[] = [];
    const fake = (count: number) =>
      insightsUseCases({
        bimElements: async (_: string, q: { page?: number; pageSize?: number }) => {
          asked.push(q.pageSize ?? 0);
          const start = ((q.page ?? 1) - 1) * 100;
          const items = Array.from({ length: Math.max(0, Math.min(100, count - start)) }, (_, k) => ({ id: String(start + k) }));
          return { items, count, hasNext: start + 100 < count, hasPrevious: start > 0 };
        },
      } as never);
    const big = await fake(730).viewerElements("f");
    expect(big.items).toHaveLength(500);
    expect(big.hasNext).toBe(true);
    expect(asked.every((s) => s === 100)).toBe(true);
    const small = await fake(230).viewerElements("f");
    expect(small.items.map((e) => e.id).slice(-1)).toEqual(["229"]);
    expect(small.hasNext).toBe(false);
    expect((await fake(0).viewerElements("f")).items).toEqual([]);
  });
});

describe("insights: workforce", () => {
  it("names workers, filters certifications by validity", async () => {
    const { i, f } = ins("cp@demo.cm");
    expect((await i.workers(ORG)).get("w-1")).toBe("Jean Mballa");
    const all = await i.certifications(ORG, 1);
    expect(all.items.map((c) => c.id)).toEqual(["ct-2", "ct-1", "ct-3"]);
    expect((await i.certifications(ORG, 1, "invalid")).items.map((c) => c.id)).toEqual(["ct-2"]);
    expect(f.calls.at(-1)?.path).toContain("worker-certifications");
    expect((await i.certifications(ORG, 1, "valid")).count).toBe(2);
  });

  it("grants and refuses pending leave only; a refusal needs a reason", async () => {
    const { i, f } = ins("cp@demo.cm");
    const [l1, l2, l3] = (await i.leaveRequests(ORG, 1)).items;
    await i.approveLeave(ORG, l1!);
    expect(f.calls.at(-1)).toMatchObject({ method: "POST", path: `/api/v1/workforce/${ORG}/leave-requests/lv-1/approve/` });
    await expect(i.approveLeave(ORG, l3!)).rejects.toMatchObject({ kind: "validation", fieldErrors: [{ message: "invalid_state" }] });
    await expect(i.rejectLeave(ORG, l3!, "x")).rejects.toMatchObject({ kind: "validation" });
    await expect(i.rejectLeave(ORG, l2!, " ")).rejects.toMatchObject({ fieldErrors: [{ field: "reason" }] });
    await i.rejectLeave(ORG, l2!, " Pic d'activité ");
    expect(f.calls.at(-1)?.body).toEqual({ reason: "Pic d'activité" });
    const after = (await i.leaveRequests(ORG, 1)).items;
    expect(after.map((l) => l.status)).toEqual(["APPROVED", "REJECTED", "APPROVED"]);
    await expect(i.approveLeave(ORG, l1!)).rejects.toMatchObject({ status: 400 });
  });
});

describe("insights: compliance", () => {
  it("lists guarantees and checklists; item status is validated then sent", async () => {
    const { i, f } = ins("cp@demo.cm");
    const g = await i.guarantees(ORG, 1);
    expect(g.items.map((x) => x.reference)).toEqual(["ECO-SOU-551", "AFB-2026-114", "SGC-AV-0098"]);
    expect(g.items[1]).toMatchObject({ type: "PERFORMANCE_BOND", amount: { amount: "42500000.00", currency: "XAF" }, projectId: PA });
    const [cl] = (await i.checklists(ORG, 1)).items;
    expect(cl).toMatchObject({ phase: "RECEPTION", status: "IN_PROGRESS", projectId: PA });
    expect(cl!.items.map((x) => [x.status, x.mandatory])).toEqual([
      ["PENDING", true],
      ["COMPLIANT", true],
      ["NON_COMPLIANT", true],
      ["NA", false],
    ]);
    await expect(i.setItemStatus(ORG, cl!.id, "ci-1", "DONE")).rejects.toMatchObject({ fieldErrors: [{ field: "status" }] });
    await i.setItemStatus(ORG, cl!.id, "ci-1", "COMPLIANT");
    expect(f.calls.at(-1)?.body).toMatchObject({ status: "COMPLIANT" });
    await i.setItemStatus(ORG, cl!.id, "ci-3", "COMPLIANT");
    expect((await i.checklists(ORG, 1)).items[0]!.status).toBe("COMPLETED");
  });

  it("a supplier guest is refused the guarantee register by role", async () => {
    await expect(ins("fou@demo.cm").i.guarantees(ORG, 1)).rejects.toMatchObject({ status: 403, denial: "permission" });
  });
});

describe("Web Push key", () => {
  it("the server key wins; the env key is a fallback only when push is enabled without a key", async () => {
    const reply = (data: unknown) => (async () => new Response(JSON.stringify({ data }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const repo = (data: unknown, fallback: string | null) => new HttpNotificationRepository(createApiClient({ baseUrl: "http://api", fetch: reply(data) }), fallback);
    expect(await repo({ enabled: true, public_key: "Server" }, "Env").webPushPublicKey()).toBe("Server");
    expect(await repo({ enabled: true, public_key: null }, "Env").webPushPublicKey()).toBe("Env");
    expect(await repo({ enabled: false, public_key: null }, "Env").webPushPublicKey()).toBeNull();
  });
});
