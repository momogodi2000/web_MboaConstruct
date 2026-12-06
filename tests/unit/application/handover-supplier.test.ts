import { describe, expect, it } from "vitest";
import { setup } from "../harness";

const ORG = "11111111-1111-4111-8111-111111111111";
const PROJECT_A = "aaaaaaaa-0000-4000-8000-000000000001";
const PROJECT_B = "aaaaaaaa-0000-4000-8000-000000000002";

describe("supplier portal use cases (M11-02, contract)", () => {
  it("reads and updates the supplier's own profile, never approval or rating", async () => {
    const h = setup({ email: "fou@demo.cm" });
    const p = await h.container.supplierPortal.profile();
    expect(p).toMatchObject({ name: "Kamga Matériaux SARL", isApproved: true, formalityStatus: "REGISTERED", paymentTermsDays: 30 });
    await expect(h.container.supplierPortal.updateProfile({ contactName: "", contactEmail: "nope", contactPhone: "", address: "", city: "", paymentTermsDays: "" })).rejects.toMatchObject({ kind: "validation" });
    const saved = await h.container.supplierPortal.updateProfile({ contactName: "F. Kamga", contactEmail: " Ventes@Kamga.CM ", contactPhone: "+237 677 11 22 33", address: "Akwa", city: "Douala", paymentTermsDays: "45" });
    expect(saved).toMatchObject({ contactEmail: "ventes@kamga.cm", paymentTermsDays: 45 });
    expect(h.calls.at(-1)).toMatchObject({ method: "PATCH", path: "/api/v1/procurement/supplier-portal/profile/" });
    expect(Object.keys(h.calls.at(-1)!.body).sort()).toEqual(["address", "city", "contact_email", "contact_name", "contact_phone", "payment_terms_days"]);
  });

  it("manages the catalogue: add, edit, availability and removal", async () => {
    const h = setup({ email: "fou@demo.cm" });
    const item = { sku: " SAB-01 ", name: " Sable de Sanaga ", description: "", unit: "m³", unitPrice: "15000", minOrderQty: "", leadTimeDays: "3", isAvailable: true };
    await expect(h.container.supplierPortal.saveItem(null, { ...item, unitPrice: "0" })).rejects.toMatchObject({ kind: "validation" });
    const added = await h.container.supplierPortal.saveItem(null, item);
    expect(added).toMatchObject({ sku: "SAB-01", name: "Sable de Sanaga", unitPrice: "15000", leadTimeDays: 3 });
    expect(h.calls.at(-1)!.body).toEqual({ sku: "SAB-01", name: "Sable de Sanaga", description: "", unit: "m³", unit_price: "15000", lead_time_days: 3, is_available: true });
    const edited = await h.container.supplierPortal.saveItem(added.id, { ...item, unitPrice: "14500" });
    expect(edited.unitPrice).toBe("14500");
    expect(h.calls.at(-1)!.method).toBe("PUT");
    expect((await h.container.supplierPortal.setAvailable(added.id, false)).isAvailable).toBe(false);
    await h.container.supplierPortal.removeItem(added.id);
    expect((await h.container.supplierPortal.catalog(1)).items.map((i) => i.sku)).toEqual(["CIM-425", "HA12"]);
  });

  it("sends a quotation only to an open request", async () => {
    const h = setup({ email: "fou@demo.cm" });
    const [open, closed] = await h.container.supplierPortal.rfqs();
    const quote = { totalAmount: "3120000", validUntil: "", deliveryDays: "2", paymentTerms: "30 jours fin de mois", notes: "Livraison sur chantier incluse" };
    const before = h.calls.length;
    await expect(h.container.supplierPortal.quote(closed!, quote)).rejects.toMatchObject({ kind: "validation", fieldErrors: [{ code: "rfq_closed" }] });
    expect(h.calls.length).toBe(before);
    const q = await h.container.supplierPortal.quote(open!, quote);
    expect(q).toMatchObject({ reference: "OFF-DDP-2026-018", status: "SUBMITTED", totalAmount: "3120000" });
    expect(h.calls.at(-1)!.body).toEqual({ total_amount: "3120000", valid_until: null, delivery_days: 2, payment_terms: "30 jours fin de mois", notes: "Livraison sur chantier incluse" });
  });

  it("is refused to non-supplier accounts", async () => {
    const h = setup({ email: "cp@demo.cm" });
    await expect(h.container.supplierPortal.profile()).rejects.toMatchObject({ status: 403 });
  });
});

describe("handover use cases (planned)", () => {
  it("lets the client report a defect on works under warranty only, and close it once fixed", async () => {
    const h = setup({ email: "cli@demo.cm" });
    const ws = await h.container.handover.warranties(ORG);
    expect(ws.map((w) => w.projectId)).toEqual([PROJECT_A, PROJECT_B]);
    const before = h.calls.length;
    await expect(h.container.handover.report(ORG, { projectId: PROJECT_B, title: "Joint de dilatation", description: "Joint fissuré sur 2 m", location: "Culée nord", severity: "MAJOR" }, ws)).rejects.toMatchObject({ fieldErrors: [{ field: "project" }] });
    expect(h.calls.length).toBe(before);
    const d = await h.container.handover.report(ORG, { projectId: PROJECT_A, title: " Fissure en façade ", description: "Fissure verticale de 1 m sous la fenêtre", location: "Façade est, 3e étage", severity: "MINOR" }, ws);
    expect(d).toMatchObject({ status: "REPORTED", title: "Fissure en façade", reportedByName: "Claire Fotso", allowedTransitions: [] });
    const open = await h.container.handover.defects(ORG, 1);
    expect(open.items.map((x) => x.reference)).toEqual([d.reference, "RES-2026-004"]);
    const all = await h.container.handover.defects(ORG, 1, "all");
    const fixed = all.items.find((x) => x.reference === "RES-2026-002")!;
    expect(fixed.allowedTransitions).toEqual(["CLOSED"]);
    expect((await h.container.handover.move(ORG, fixed, "CLOSED", "")).status).toBe("CLOSED");
  });

  it("lets the contractor acknowledge, and asks why on a refusal", async () => {
    const h = setup({ email: "cp@demo.cm" });
    const [d] = (await h.container.handover.defects(ORG, 1)).items;
    expect(d!.allowedTransitions).toEqual(["ACKNOWLEDGED", "REJECTED"]);
    await expect(h.container.handover.move(ORG, d!, "REJECTED", "non")).rejects.toMatchObject({ fieldErrors: [{ field: "note" }] });
    await expect(h.container.handover.move(ORG, d!, "CLOSED", "")).rejects.toMatchObject({ kind: "validation" });
    const ack = await h.container.handover.move(ORG, d!, "ACKNOWLEDGED", "");
    expect(ack).toMatchObject({ status: "ACKNOWLEDGED", allowedTransitions: ["IN_PROGRESS", "REJECTED"] });
  });

  it("is refused to roles outside handover", async () => {
    const h = setup({ email: "fou@demo.cm" });
    await expect(h.container.handover.warranties(ORG)).rejects.toMatchObject({ status: 403 });
  });
});
