import { describe, expect, it } from "vitest";
import { isOpenDefect, isResponseLate, isUnderWarranty, validateDefect, warrantyDaysLeft } from "@/domain/handover/rules";
import { type Defect, type Warranty } from "@/domain/handover/types";
import { canQuote, validateCatalogItem, validateProfile, validateQuotation } from "@/domain/supplier-portal/rules";
import { type Rfq } from "@/domain/supplier-portal/types";

const codes = (e: readonly { field: string | null; code: string }[]) => e.map((x) => `${x.field}:${x.code}`);
const warranty = (w: Partial<Warranty> = {}): Warranty => ({ projectId: "p", projectName: "P", handoverDate: "2026-08-01", warrantyEndsAt: "2027-08-01", retentionReleaseOn: null, ...w });
const defect = (d: Partial<Defect> = {}): Defect => ({
  id: "d",
  reference: "RES-1",
  projectId: "p",
  projectName: "P",
  title: "Fissure",
  description: "",
  location: "",
  severity: "MINOR",
  status: "REPORTED",
  reportedAt: "2026-12-01T00:00:00Z",
  reportedByName: "",
  responseDueAt: "2026-12-04T00:00:00Z",
  resolutionNote: "",
  allowedTransitions: [],
  ...d,
});

describe("handover and warranty rules", () => {
  it("counts whole warranty days left, including the last day", () => {
    expect(warrantyDaysLeft(warranty(), "2026-12-06")).toBe(238);
    expect(warrantyDaysLeft(warranty(), "2027-08-01")).toBe(0);
    expect(isUnderWarranty(warranty(), "2027-08-01")).toBe(true);
    expect(isUnderWarranty(warranty(), "2027-08-02")).toBe(false);
    expect(isUnderWarranty(warranty(), "2026-07-31")).toBe(false);
  });

  it("accepts a defect only on works under warranty, with a title, a description and a place", () => {
    const ws = [warranty(), warranty({ projectId: "old", warrantyEndsAt: "2026-01-01" })];
    const ok = { projectId: "p", title: "Infiltration", description: "Traces d'humidité au plafond", location: "Séjour 4B", severity: "MAJOR" as const };
    expect(validateDefect(ok, ws, "2026-12-06")).toEqual([]);
    expect(codes(validateDefect({ ...ok, projectId: "old" }, ws, "2026-12-06"))).toEqual(["project:not_under_warranty"]);
    expect(codes(validateDefect({ ...ok, projectId: "" }, ws, "2026-12-06"))).toEqual(["project:required"]);
    expect(codes(validateDefect({ ...ok, title: "x", description: "court", location: " " }, ws, "2026-12-06"))).toEqual(["title:required", "description:required", "location:required"]);
    expect(codes(validateDefect({ ...ok, title: "t".repeat(201), description: "d".repeat(5001) }, ws, "2026-12-06"))).toEqual(["title:too_long", "description:too_long"]);
  });

  it("knows open defects and late first responses", () => {
    expect(isOpenDefect(defect())).toBe(true);
    expect(isOpenDefect(defect({ status: "CLOSED" }))).toBe(false);
    expect(isResponseLate(defect(), new Date("2026-12-05T00:00:00Z"))).toBe(true);
    expect(isResponseLate(defect({ status: "ACKNOWLEDGED" }), new Date("2026-12-05T00:00:00Z"))).toBe(false);
    expect(isResponseLate(defect(), new Date("2026-12-03T00:00:00Z"))).toBe(false);
  });
});

describe("supplier portal rules (M11-02)", () => {
  it("checks contact details only when given", () => {
    const p = { contactName: "", contactEmail: "", contactPhone: "", address: "", city: "", paymentTermsDays: "" };
    expect(validateProfile(p)).toEqual([]);
    expect(codes(validateProfile({ ...p, contactEmail: "x@", contactPhone: "abc", paymentTermsDays: "400" }))).toEqual(["contact_email:invalid_email", "contact_phone:invalid", "payment_terms_days:invalid"]);
  });

  it("requires a name, a unit and a positive price on catalogue items", () => {
    const i = { sku: "", name: "Ciment", description: "", unit: "sac", unitPrice: "5200", minOrderQty: "", leadTimeDays: "", isAvailable: true };
    expect(validateCatalogItem(i)).toEqual([]);
    expect(codes(validateCatalogItem({ ...i, name: " ", unit: "", unitPrice: "" }))).toEqual(["name:required", "unit:required", "unit_price:required"]);
    expect(codes(validateCatalogItem({ ...i, unitPrice: "0", minOrderQty: "1,5", leadTimeDays: "999" }))).toEqual(["unit_price:invalid", "min_order_qty:invalid", "lead_time_days:invalid"]);
    expect(codes(validateCatalogItem({ ...i, name: "n".repeat(201) }))).toEqual(["name:too_long"]);
  });

  it("quotes only open requests before their deadline, with amount, terms and notes", () => {
    const rfq: Rfq = { id: "r", reference: "DDP-1", title: "", description: "", category: "", deliveryLocation: "", deadline: "2026-12-10T12:00:00Z", status: "SENT" };
    expect(canQuote(rfq, new Date("2026-12-06T00:00:00Z"))).toBe(true);
    expect(canQuote(rfq, new Date("2026-12-11T00:00:00Z"))).toBe(false);
    expect(canQuote({ ...rfq, status: "CLOSED" }, new Date("2026-12-06T00:00:00Z"))).toBe(false);
    const q = { totalAmount: "3120000", validUntil: "", deliveryDays: "", paymentTerms: "30 jours", notes: "Livraison incluse" };
    expect(validateQuotation(q, "2026-12-06")).toEqual([]);
    expect(codes(validateQuotation({ ...q, totalAmount: "", paymentTerms: " ", notes: "" }, "2026-12-06"))).toEqual(["total_amount:required", "payment_terms:required", "notes:required"]);
    expect(codes(validateQuotation({ ...q, totalAmount: "-1", validUntil: "2026-12-01", deliveryDays: "x" }, "2026-12-06"))).toEqual(["total_amount:invalid", "valid_until:invalid", "delivery_days:invalid"]);
  });
});
