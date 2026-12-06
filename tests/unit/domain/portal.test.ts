import { describe, expect, it } from "vitest";
import { canPost, canStamp, validateComment, validateDiscussion } from "@/domain/collaboration/rules";
import { type Discussion, type ProjectDocument } from "@/domain/collaboration/types";
import { invoiceActions, invoiceBalance, purchaseOrderActions, situationActions, validateInvoiceDraft, validateWorkSituation } from "@/domain/finance/rules";
import { type Invoice, type PurchaseOrder, type WorkSituation } from "@/domain/finance/types";

const fields = (e: { field: string | null }[]) => e.map((x) => x.field);
const invoice = (over: Partial<Invoice> = {}): Invoice =>
  ({ id: "i", number: "F1", type: "outgoing", status: "draft", invoiceDate: "2026-12-01", dueDate: "2026-12-31", total: { amount: "1000.50", currency: "XAF" }, amountPaid: "0", notes: "", projectId: null, supplierId: null, paymentReference: "", version: 1, ...over }) as Invoice;

describe("collaboration rules", () => {
  it("stamps only documents in review; posts only in open discussions", () => {
    expect(canStamp({ status: "REVIEW" } as ProjectDocument)).toBe(true);
    expect(canStamp({ status: "APPROVED" } as ProjectDocument)).toBe(false);
    expect(canPost({ isClosed: false } as Discussion)).toBe(true);
    expect(canPost({ isClosed: true } as Discussion)).toBe(false);
  });

  it("validates discussions and comments", () => {
    expect(validateDiscussion("p", "Sujet")).toEqual([]);
    expect(fields(validateDiscussion("", " "))).toEqual(["project", "title"]);
    expect(fields(validateDiscussion("p", "x".repeat(256)))).toEqual(["title"]);
    expect(validateComment("ok")).toEqual([]);
    expect(fields(validateComment("  "))).toEqual(["content"]);
    expect(fields(validateComment("x".repeat(10_001)))).toEqual(["content"]);
  });
});

describe("finance rules", () => {
  it("derives invoice actions from the status", () => {
    expect(invoiceActions(invoice())).toEqual({ edit: true, submit: true, approve: false, pay: false, cancel: true });
    expect(invoiceActions(invoice({ status: "submitted" }))).toMatchObject({ approve: true, cancel: true, submit: false });
    expect(invoiceActions(invoice({ status: "partially_paid" })).pay).toBe(true);
    expect(invoiceActions(invoice({ status: "paid" }))).toEqual({ edit: false, submit: false, approve: false, pay: false, cancel: false });
  });

  it("computes the balance exactly and never below zero", () => {
    expect(invoiceBalance(invoice({ amountPaid: "250.25" }))).toBe("750.25");
    expect(invoiceBalance(invoice({ amountPaid: "2000" }))).toBe("0.00");
    expect(invoiceBalance(invoice({ total: { amount: "4500000", currency: "XAF" }, amountPaid: "" }))).toBe("4500000.00");
  });

  it("work statement and purchase order transitions", () => {
    expect(situationActions({ status: "draft" } as WorkSituation)).toEqual({ submit: true, approve: false, pay: false });
    expect(situationActions({ status: "submitted" } as WorkSituation).approve).toBe(true);
    expect(situationActions({ status: "approved" } as WorkSituation).pay).toBe(true);
    expect(purchaseOrderActions({ status: "pending_second_approval" } as PurchaseOrder).approve).toBe(true);
    expect(purchaseOrderActions({ status: "approved" } as PurchaseOrder).approve).toBe(false);
  });

  it("validates invoice drafts", () => {
    const ok = { number: "F-1", invoiceDate: "2026-12-01", dueDate: "2026-12-31", type: "outgoing" as const, projectId: "", notes: "" };
    expect(validateInvoiceDraft(ok)).toEqual([]);
    expect(fields(validateInvoiceDraft({ ...ok, number: "", invoiceDate: "x", dueDate: "y" }))).toEqual(["invoice_number", "invoice_date", "due_date"]);
    expect(validateInvoiceDraft({ ...ok, dueDate: "2026-11-01" })[0]?.message).toBe("due_before_date");
  });

  it("validates work statements", () => {
    const ok = { projectId: "p", periodStart: "2026-12-01", periodEnd: "2026-12-31", cumulativeAmount: "1000", retentionPercent: "5" };
    expect(validateWorkSituation(ok)).toEqual([]);
    expect(validateWorkSituation({ ...ok, retentionPercent: "" })).toEqual([]);
    expect(fields(validateWorkSituation({ projectId: "", periodStart: "", periodEnd: "", cumulativeAmount: "x", retentionPercent: "150" }))).toEqual([
      "project",
      "period_start",
      "period_end",
      "cumulative_amount",
      "retention_percent",
    ]);
    expect(validateWorkSituation({ ...ok, periodEnd: "2026-11-01" })[0]?.message).toBe("end_before_start");
  });
});
