import { describe, expect, it } from "vitest";
import { setup } from "../harness";

const ORG = "11111111-1111-4111-8111-111111111111";

describe("equipment use cases (M15, read on the web)", () => {
  it("lists the register from the contract endpoint and maps utilisation keys", async () => {
    const h = setup({ email: "ing@demo.cm" });
    const page = await h.container.equipment.list(ORG, 1, "  gru ");
    expect(page.items.map((e) => e.assetCode)).toEqual(["GRU-02"]);
    expect(page.items[0]).toMatchObject({ category: "lifting", status: "available", isRented: true, dailyRentalRate: "350000.00", supplierName: "Locamat Douala" });
    expect(h.calls.at(-1)).toMatchObject({ path: `/api/v1/workforce/${ORG}/equipment/` });
    expect(h.calls.at(-1)!.search).toContain("search=gru");
    expect(await h.container.equipment.utilization(ORG, "eq-2")).toEqual({ windowDays: 90, assignedDays: 12, percent: 13.3, rentalCost: "4200000.00" });
  });

  it("reads fuel logs and work orders from the planned endpoints, scoped to the organization", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const logs = await h.container.equipment.fuelLogs(ORG, "eq-1");
    expect(logs.map((l) => l.liters)).toEqual(["120.50", "98.00"]);
    expect(logs[0]).toMatchObject({ meterReading: 4210, recordedByName: "Thierry Abena" });
    expect(h.calls.at(-1)!.search).toBe(`?organization=${ORG}`);
    const orders = await h.container.equipment.workOrders(ORG, "eq-1");
    expect(orders.map((o) => [o.number, o.status])).toEqual([
      ["OT-2026-029", "OPEN"],
      ["OT-2026-017", "DONE"],
    ]);
  });

  it("is refused to roles without M3-14", async () => {
    const h = setup({ email: "fin@demo.cm" });
    await expect(h.container.equipment.list(ORG, 1)).rejects.toMatchObject({ status: 403 });
  });
});

describe("contract use cases (M16, planned)", () => {
  it("filters by status and only sends transitions the server offers, with the version", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const all = await h.container.contracts.contracts(ORG, 1);
    expect(all.items.map((c) => c.reference)).toEqual(["CT-2026-004", "CT-2026-011", "CT-2025-019"]);
    const active = await h.container.contracts.contracts(ORG, 1, "ACTIVE");
    const ct = active.items[0]!;
    expect(ct).toMatchObject({ status: "ACTIVE", value: { amount: "1450000000.00", currency: "XAF" }, projectName: "Immeuble R+4 Bonapriso", version: 3 });
    expect(ct.allowedTransitions).toEqual(["SUSPENDED", "PRACTICAL_COMPLETION", "TERMINATED"]);
    const before = h.calls.length;
    await expect(h.container.contracts.transition(ORG, ct, "CLOSED", "")).rejects.toMatchObject({ kind: "validation" });
    expect(h.calls.length).toBe(before);
    const moved = await h.container.contracts.transition(ORG, ct, "SUSPENDED", "  Arrêt administratif  ");
    expect(moved).toMatchObject({ status: "SUSPENDED", version: 4 });
    expect(h.calls.at(-1)!.body).toEqual({ organization: ORG, to: "SUSPENDED", note: "Arrêt administratif", version: 3 });
    await expect(h.container.contracts.transition(ORG, ct, "SUSPENDED", "")).rejects.toMatchObject({ status: 409 });
  });

  it("records a person's claim decision with its reason; nobody decides their own claim", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const claims = await h.container.contracts.claims(ORG, "ct-1");
    const eot = claims.find((c) => c.reference === "RCL-2026-002")!;
    const own = claims.find((c) => c.reference === "RCL-2026-003")!;
    expect(eot).toMatchObject({ type: "EXTENSION_OF_TIME", daysClaimed: 21, canDecide: true });
    expect(own.canDecide).toBe(false);
    await expect(h.container.contracts.decideClaim(ORG, eot, { outcome: "PARTIALLY_ACCEPTED", reason: "Pluies attestées", amountGranted: "", daysGranted: "" })).rejects.toMatchObject({ kind: "validation" });
    const decided = await h.container.contracts.decideClaim(ORG, eot, { outcome: "PARTIALLY_ACCEPTED", reason: "  Pluies attestées par la météo nationale  ", amountGranted: "", daysGranted: "12" });
    expect(decided).toMatchObject({ status: "PARTIALLY_ACCEPTED", daysGranted: 12, decidedByName: "Chantal Mbarga", decisionReason: "Pluies attestées par la météo nationale", canDecide: false });
    expect(h.calls.at(-1)!.body).toEqual({ organization: ORG, outcome: "PARTIALLY_ACCEPTED", reason: "Pluies attestées par la météo nationale", amount_granted: null, days_granted: 12 });
    await expect(h.container.contracts.decideClaim(ORG, own, { outcome: "ACCEPTED", reason: "Je valide ma propre réclamation", amountGranted: "", daysGranted: "" })).rejects.toMatchObject({ status: 403 });
  });

  it("lists obligations and refuses roles without M3-18", async () => {
    const h = setup({ email: "fin@demo.cm" });
    const list = await h.container.contracts.obligations(ORG, "ct-1");
    expect(list.map((o) => [o.party, o.status])).toEqual([
      ["US", "PENDING"],
      ["COUNTERPARTY", "PENDING"],
      ["US", "MET"],
    ]);
    const ing = setup({ email: "ing@demo.cm" });
    await expect(ing.container.contracts.contracts(ORG, 1)).rejects.toMatchObject({ status: 403 });
  });
});
