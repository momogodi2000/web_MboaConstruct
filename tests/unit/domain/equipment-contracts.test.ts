import { describe, expect, it } from "vitest";
import { CONTRACT_STATUSES, isLateObligation, isOpenClaim, validateClaimDecision } from "@/domain/contracts/rules";
import { type Claim, type Obligation } from "@/domain/contracts/types";
import { CATEGORIES, fuelTotals, isOpenOrder, isOverdueOrder, sumDecimals } from "@/domain/equipment/rules";
import { type FuelLog, type WorkOrder } from "@/domain/equipment/types";

const order = (o: Partial<WorkOrder> = {}): WorkOrder => ({ id: "w", number: "OT-1", kind: "PREVENTIVE", status: "OPEN", title: "Vidange", dueDate: "2026-12-01", completedAt: null, cost: null, ...o });
const log = (liters: string, cost: string): FuelLog => ({ id: liters, date: "2026-12-01", liters, cost, meterReading: null, projectId: null, recordedByName: "" });
const claim = (c: Partial<Claim> = {}): Claim => ({
  id: "c",
  contractId: "k",
  reference: "RCL-1",
  type: "ADDITIONAL_COST",
  title: "Fondations",
  status: "SUBMITTED",
  amountClaimed: { amount: "1000000.00", currency: "XAF" },
  daysClaimed: 20,
  amountGranted: null,
  daysGranted: null,
  submittedAt: "2026-11-01T00:00:00Z",
  decidedByName: null,
  decisionReason: "",
  canDecide: true,
  ...c,
});
const codes = (e: readonly { field: string | null; code: string }[]) => e.map((x) => `${x.field}:${x.code}`);

describe("equipment rules (M15)", () => {
  it("lists the contract's categories and flags open and overdue work orders", () => {
    expect(CATEGORIES).toHaveLength(8);
    expect(isOpenOrder(order())).toBe(true);
    expect(isOpenOrder(order({ status: "DONE" }))).toBe(false);
    expect(isOverdueOrder(order(), "2026-12-06")).toBe(true);
    expect(isOverdueOrder(order({ status: "IN_PROGRESS" }), "2026-11-30")).toBe(false);
    expect(isOverdueOrder(order({ status: "CANCELLED" }), "2026-12-06")).toBe(false);
    expect(isOverdueOrder(order({ dueDate: null }), "2026-12-06")).toBe(false);
  });

  it("sums decimal strings without floating point", () => {
    expect(sumDecimals(["0.10", "0.20"])).toBe("0.30");
    expect(sumDecimals(["120.5", "98", ""])).toBe("218.50");
    expect(sumDecimals([])).toBe("0.00");
    expect(fuelTotals([log("120.50", "84350.00"), log("98.00", "68600.00")])).toEqual({ liters: "218.50", cost: "152950.00" });
  });
});

describe("contract rules (M16)", () => {
  it("knows the 12 states and which claims are still open", () => {
    expect(CONTRACT_STATUSES).toHaveLength(12);
    expect(new Set(CONTRACT_STATUSES).size).toBe(12);
    expect(isOpenClaim(claim())).toBe(true);
    expect(isOpenClaim(claim({ status: "UNDER_REVIEW" }))).toBe(true);
    expect(isOpenClaim(claim({ status: "REJECTED" }))).toBe(false);
  });

  it("requires a written reason and, for a partial acceptance, less than what was claimed", () => {
    const d = { outcome: "ACCEPTED" as const, reason: "Conforme au CCAP", amountGranted: "", daysGranted: "" };
    expect(validateClaimDecision(claim(), d)).toEqual([]);
    expect(codes(validateClaimDecision(claim(), { ...d, reason: "trop bref" }))).toEqual(["reason:required"]);
    const partial = { ...d, outcome: "PARTIALLY_ACCEPTED" as const };
    expect(codes(validateClaimDecision(claim(), partial))).toEqual(["amount_granted:required"]);
    expect(validateClaimDecision(claim(), { ...partial, amountGranted: "400000.00" })).toEqual([]);
    expect(validateClaimDecision(claim(), { ...partial, daysGranted: "10" })).toEqual([]);
    expect(codes(validateClaimDecision(claim(), { ...partial, amountGranted: "1000000" }))).toEqual(["amount_granted:invalid"]);
    expect(codes(validateClaimDecision(claim(), { ...partial, amountGranted: "12,5" }))).toEqual(["amount_granted:invalid"]);
    expect(codes(validateClaimDecision(claim(), { ...partial, daysGranted: "20" }))).toEqual(["days_granted:invalid"]);
    expect(codes(validateClaimDecision(claim(), { ...partial, daysGranted: "-1" }))).toEqual(["days_granted:invalid"]);
  });

  it("flags late obligations only while pending", () => {
    const o = (x: Partial<Obligation>): Obligation => ({ id: "o", contractId: "k", title: "Caution", party: "US", dueDate: "2026-12-01", status: "PENDING", ...x });
    expect(isLateObligation(o({}), "2026-12-06")).toBe(true);
    expect(isLateObligation(o({ status: "MET" }), "2026-12-06")).toBe(false);
    expect(isLateObligation(o({ dueDate: null }), "2026-12-06")).toBe(false);
    expect(isLateObligation(o({}), "2026-11-30")).toBe(false);
  });
});
