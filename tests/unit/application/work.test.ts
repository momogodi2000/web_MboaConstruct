import { describe, expect, it } from "vitest";
import { setup } from "../harness";

const ORG = "11111111-1111-4111-8111-111111111111";

describe("approval use cases", () => {
  it("lists what waits on the user and refuses a rejection without a reason before calling", async () => {
    const h = setup({ email: "fin@demo.cm" });
    const page = await h.container.approvals.inbox(ORG, { state: "PENDING" }, 1);
    expect(page.items.map((i) => i.reference)).toEqual(["FAC-2026-014", "BC-0042", "DEP-118"]);
    const inv = page.items[0]!;
    expect(inv.amount).toEqual({ amount: "12500000.00", currency: "XAF" });
    expect(inv.steps).toBe(2);
    const before = h.calls.length;
    await expect(h.container.approvals.decide(ORG, inv, "REJECT", "  ")).rejects.toMatchObject({ kind: "validation" });
    expect(h.calls.length).toBe(before);
    const moved = await h.container.approvals.decide(ORG, inv, "APPROVE", "");
    expect(moved).toMatchObject({ state: "PENDING", step: 2, canDecide: false, blockedBy: "NOT_ASSIGNED" });
    expect(h.calls.at(-1)?.body).toMatchObject({ organization: ORG, decision: "APPROVE", version: 1 });
  });

  it("the server refuses self-approval and stale versions", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const items = (await h.container.approvals.inbox(ORG, { state: "PENDING" }, 1)).items;
    const own = items.find((i) => i.reference === "BC-0042")!;
    expect(own.blockedBy).toBe("SELF_APPROVAL");
    await expect(h.container.approvals.decide(ORG, own, "APPROVE", "")).rejects.toMatchObject({ status: 403, code: "SELF_APPROVAL" });
    const leave = items.find((i) => i.kind === "LEAVE_REQUEST")!;
    await expect(h.container.approvals.decide(ORG, { ...leave, version: 9 }, "APPROVE", "")).rejects.toMatchObject({ kind: "conflict", currentVersion: 1 });
    const done = await h.container.approvals.decide(ORG, leave, "RETURN", "Dates à corriger");
    expect(done.state).toBe("RETURNED");
    expect(done.history.at(-1)).toMatchObject({ decision: "RETURN", comment: "Dates à corriger" });
    expect((await h.container.approvals.item(ORG, leave.id)).state).toBe("RETURNED");
    const decided = await h.container.approvals.inbox(ORG, { state: "DECIDED", kind: "LEAVE_REQUEST" }, 1);
    expect(decided.items.map((i) => i.id)).toEqual([leave.id]);
  });
});

describe("search use cases", () => {
  it("does not call the API under two characters and returns only readable records", async () => {
    const h = setup({ email: "tec@demo.cm" });
    expect((await h.container.search.search(ORG, { q: " d " }, 1)).items).toEqual([]);
    expect(h.calls).toHaveLength(0);
    const tec = await h.container.search.search(ORG, { q: "dalle" }, 1);
    expect(tec.items.map((i) => i.type).sort()).toEqual(["DOCUMENT", "TASK"]);
    const cp = setup({ email: "cp@demo.cm" });
    const all = await cp.container.search.search(ORG, { q: "dalle  r+2", type: "INVOICE" }, 1);
    expect(all.items.map((i) => i.title)).toEqual(["FAC-2026-014 — situation n°3"]);
    expect(all.items[0]!.projectName).toBe("Immeuble R+4 Bonapriso");
    expect(new URLSearchParams(cp.calls.at(-1)?.search).get("q")).toBe("dalle r+2");
  });
});

describe("calendar use cases", () => {
  it("asks for the visible grid of the month, filtered by role, kind and project", async () => {
    const h = setup({ email: "fin@demo.cm" });
    const events = await h.container.calendar.month(ORG, new Date());
    // FIN sees shared meetings, milestones and invoice due dates, never site inspections.
    expect(events.some((e) => e.kind === "MEETING")).toBe(true);
    expect(events.every((e) => ["MEETING", "MILESTONE", "INVOICE_DUE"].includes(e.kind))).toBe(true);
    expect(h.calls.at(-1)?.search).toMatch(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
    await h.container.calendar.month(ORG, new Date(), { kinds: ["MEETING", "MILESTONE"], projectId: "p" });
    const q = new URLSearchParams(h.calls.at(-1)?.search);
    expect([q.get("kind"), q.get("project")]).toEqual(["MEETING,MILESTONE", "p"]);
  });
});
