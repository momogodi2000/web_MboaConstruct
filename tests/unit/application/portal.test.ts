import { describe, expect, it } from "vitest";
import { buildContainer } from "@/di/container";
import { createApiClient } from "@/infrastructure/api/client";
import { toDocument } from "@/infrastructure/repositories/collaboration-repository";
import { seed } from "../../e2e/mock-api/world.ts";
import { mockFetch } from "../mock-fetch";

const ORG = "11111111-1111-4111-8111-111111111111";
const PROJECT = "aaaaaaaa-0000-4000-8000-000000000001";

function container(email: string, world = seed()) {
  const f = mockFetch(email, world);
  return { c: buildContainer(createApiClient({ baseUrl: "http://api", fetch: f.impl })), f };
}

describe("collaboration use cases", () => {
  it("documents: guests see only shared, non-confidential documents", async () => {
    const cp = container("cp@demo.cm").c;
    expect((await cp.collaboration.documents(1)).count).toBe(4);
    expect((await cp.collaboration.documents(1, " géotech ")).items.map((d) => d.number)).toEqual(["GEO-01"]);
    const cli = container("cli@demo.cm").c;
    const shared = await cli.collaboration.documents(1);
    expect(shared.items.map((d) => d.id)).toEqual(["doc-1", "doc-2"]);
    expect(shared.items[0]).toMatchObject({ status: "REVIEW", stamp: null, fileName: "FER-12-C.pdf", folderName: "Gros œuvre", sizeBytes: 1_200_000 });
  });

  it("stamps a document under review (client approval, M5-07)", async () => {
    const { c, f } = container("cli@demo.cm");
    await expect(c.collaboration.stampDocument("doc-1", "NOPE" as never)).rejects.toMatchObject({ kind: "validation" });
    const d = await c.collaboration.stampDocument("doc-1", "APPROVED");
    expect(d).toMatchObject({ stamp: "APPROVED", status: "APPROVED" });
    expect(f.calls.at(-1)?.body).toEqual({ stamp: "APPROVED" });
    // A supplier has no stamp right (M5-07 is not in the FOU role).
    const fou = container("fou@demo.cm").c;
    await expect(fou.collaboration.stampDocument("doc-1", "REJECTED")).rejects.toMatchObject({ kind: "denied", denial: "permission" });
  });

  it("discussions: create, comment, close", async () => {
    const { c, f } = container("cp@demo.cm");
    const list = await c.collaboration.discussions(1);
    expect(list.items[0]).toMatchObject({ title: "Planning de coulage R+2", commentCount: 2, isClosed: false });
    await expect(c.collaboration.createDiscussion("", " ")).rejects.toMatchObject({ kind: "validation" });
    await c.collaboration.createDiscussion(PROJECT, " Réception des menuiseries ");
    const created = (await c.collaboration.discussions(1)).items[0]!;
    expect(created.title).toBe("Réception des menuiseries");
    await expect(c.collaboration.postComment(created.id, "  ")).rejects.toMatchObject({ kind: "validation" });
    await c.collaboration.postComment(created.id, "Visite fixée lundi.");
    expect(f.calls.at(-1)?.body).toEqual({ content: "Visite fixée lundi.", discussion: created.id });
    const comments = await c.collaboration.comments(created.id, 1);
    expect(comments.items[0]).toMatchObject({ content: "Visite fixée lundi.", authorId: "u-cp", isDeleted: false });
    expect(f.calls.at(-1)?.path).toBe("/api/v1/comments/");
    const closed = await c.collaboration.closeDiscussion(created);
    expect(closed.isClosed).toBe(true);
    await expect(c.collaboration.postComment(created.id, "Trop tard")).rejects.toMatchObject({ kind: "validation" });
    expect((await c.collaboration.comments("unknown", 1)).count).toBe(0);
  });

  it("maps a document without version metadata defensively", () => {
    const d = toDocument({ id: "x", title: "T", current_version: null, created_at: "", updated_at: "u", category_details: null, folder_details: null } as never);
    expect(d).toMatchObject({ fileName: "", sizeBytes: null, stamp: null, status: "DRAFT", projectId: null });
  });
});

describe("project finance use cases", () => {
  it("supplier creates and submits an invoice; scoping hides others' invoices", async () => {
    const world = seed();
    const fou = container("fou@demo.cm", world).c;
    expect((await fou.finance.invoices(1)).items.map((i) => i.number)).toEqual(["FOU-778"]);
    await expect(fou.finance.createInvoice(ORG, { number: "", invoiceDate: "2026-12-01", dueDate: "2026-11-01", type: "incoming", projectId: PROJECT, notes: "" })).rejects.toMatchObject({ kind: "validation" });
    const created = await fou.finance.createInvoice(ORG, { number: " FOU-790 ", invoiceDate: "2026-12-06", dueDate: "2027-01-05", type: "incoming", projectId: PROJECT, notes: " Livraison béton " });
    expect(created).toMatchObject({ number: "FOU-790", status: "draft", type: "incoming", notes: "Livraison béton", version: 1 });
    const submitted = await fou.finance.invoiceAction(created, "submit");
    expect(submitted.status).toBe("submitted");
    // The supplier cannot approve its own invoice (M6-03 is not in the FOU role).
    await expect(fou.finance.invoiceAction(submitted, "approve")).rejects.toMatchObject({ kind: "denied" });
    expect((await fou.finance.invoices(1, "submitted")).count).toBe(1);
  });

  it("notes edit uses If-Match; a stale copy is a conflict", async () => {
    const { c, f } = container("fin@demo.cm");
    const draft = (await c.finance.invoices(1, "draft")).items[0]!;
    const v2 = await c.finance.updateInvoiceNotes(draft, " Ajout bon de livraison ");
    expect(v2).toMatchObject({ notes: "Ajout bon de livraison", version: 2 });
    expect(f.calls.at(-1)?.headers.get("if-match")).toBe('"1"');
    await expect(c.finance.updateInvoiceNotes(draft, "écrasement")).rejects.toMatchObject({ kind: "conflict", currentVersion: 2 });
  });

  it("finance approves and records payments", async () => {
    const { c } = container("fin@demo.cm");
    const list = await c.finance.invoices(1);
    const submitted = list.items.find((i) => i.number === "FAC-2026-041")!;
    const approved = await c.finance.invoiceAction(submitted, "approve");
    expect(approved.status).toBe("approved");
    await expect(c.finance.payInvoice(approved, "0", "")).rejects.toMatchObject({ kind: "validation" });
    expect(await c.finance.payInvoice(approved, "1500000", " MOMO-1 ")).toMatchObject({ status: "partially_paid", amountPaid: "1500000.00", paymentReference: "MOMO-1" });
    const partial = (await c.finance.invoices(1, "partially_paid")).items[0]!;
    await expect(c.finance.payInvoice(partial, "9999999", "")).rejects.toMatchObject({ kind: "validation" });
    const cancelled = await c.finance.invoiceAction((await c.finance.invoices(1, "draft")).items[0]!, "cancel");
    expect(cancelled.status).toBe("cancelled");
  });

  it("work statements: subcontractor creates and submits, contractor approves and pays", async () => {
    const world = seed();
    const str = container("str@demo.cm", world).c;
    await expect(str.finance.createSituation({ projectId: PROJECT, periodStart: "2026-12-01", periodEnd: "2026-11-01", cumulativeAmount: "x", retentionPercent: "5" })).rejects.toMatchObject({ kind: "validation" });
    await expect(str.finance.createSituation({ projectId: PROJECT, periodStart: "2026-12-01", periodEnd: "2026-12-31", cumulativeAmount: "100", retentionPercent: "5" })).rejects.toMatchObject({ kind: "validation" });
    const s = await str.finance.createSituation({ projectId: PROJECT, periodStart: "2026-12-01", periodEnd: "2026-12-31", cumulativeAmount: " 15000000 ", retentionPercent: "" });
    expect(s).toMatchObject({ status: "draft", currentPeriod: { amount: "3000000.00" }, netDue: { amount: "2850000.00" } });
    const sub = await str.finance.situationAction(s, "submit");
    await expect(str.finance.situationAction(sub, "approve")).rejects.toMatchObject({ kind: "denied" });
    const cp = container("cp@demo.cm", world).c;
    const approved = await cp.finance.situationAction(sub, "approve");
    expect(approved.status).toBe("approved");
    expect((await cp.finance.situationAction(approved, "pay")).status).toBe("paid");
    await expect(cp.finance.situationAction(approved, "pay")).rejects.toMatchObject({ kind: "validation" });
  });

  it("purchase orders: client approves; supplier sees its order", async () => {
    const world = seed();
    const fou = container("fou@demo.cm", world).c;
    const po = (await fou.finance.purchaseOrders(1)).items[0]!;
    expect(po).toMatchObject({ number: "BC-2026-019", status: "submitted", supplierId: "sup-fou" });
    await expect(fou.finance.approvePurchaseOrder(po)).rejects.toMatchObject({ kind: "denied" });
    const cli = container("cli@demo.cm", world).c;
    expect((await cli.finance.approvePurchaseOrder(po)).status).toBe("approved");
    await expect(cli.finance.approvePurchaseOrder(po)).rejects.toMatchObject({ kind: "validation" });
  });

  it("payments history is internal (M6-09)", async () => {
    const cp = container("cp@demo.cm").c;
    expect((await cp.finance.payments(1)).items[0]).toMatchObject({ reference: "FAC-2026-038", status: "SUCCESSFUL", amount: { amount: "1000000.00", currency: "XAF" } });
    const cli = container("cli@demo.cm").c;
    expect((await cli.finance.payments(1)).count).toBe(0);
  });
});
