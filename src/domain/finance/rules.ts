import { type FieldError } from "../shared/errors";
import { type Invoice, type InvoiceDraft, type PurchaseOrder, type WorkSituation, type WorkSituationDraft } from "./types";

const DECIMAL = /^\d+(?:\.\d{1,2})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const req = (field: string): FieldError => ({ field, code: "REQUIRED", message: "required" });

/** Workflow transitions offered by the UI; the API decides (and refuses with a field error). */
export const invoiceActions = (i: Invoice) => ({
  edit: i.status === "draft",
  submit: i.status === "draft",
  approve: i.status === "submitted",
  pay: i.status === "approved" || i.status === "partially_paid" || i.status === "overdue",
  cancel: i.status === "draft" || i.status === "submitted",
});

export const situationActions = (s: WorkSituation) => ({
  submit: s.status === "draft",
  approve: s.status === "submitted",
  pay: s.status === "approved",
});

export const purchaseOrderActions = (p: PurchaseOrder) => ({
  approve: p.status === "submitted" || p.status === "pending_second_approval",
});

export function validateInvoiceDraft(d: InvoiceDraft): FieldError[] {
  const errors: FieldError[] = [];
  if (!d.number.trim()) errors.push(req("invoice_number"));
  if (!DATE.test(d.invoiceDate)) errors.push(req("invoice_date"));
  if (!DATE.test(d.dueDate)) errors.push(req("due_date"));
  else if (DATE.test(d.invoiceDate) && d.dueDate < d.invoiceDate) errors.push({ field: "due_date", code: "BEFORE_START", message: "due_before_date" });
  return errors;
}

export function validateWorkSituation(d: WorkSituationDraft): FieldError[] {
  const errors: FieldError[] = [];
  if (!d.projectId) errors.push(req("project"));
  if (!DATE.test(d.periodStart)) errors.push(req("period_start"));
  if (!DATE.test(d.periodEnd)) errors.push(req("period_end"));
  else if (DATE.test(d.periodStart) && d.periodEnd < d.periodStart) errors.push({ field: "period_end", code: "BEFORE_START", message: "end_before_start" });
  if (!DECIMAL.test(d.cumulativeAmount)) errors.push({ field: "cumulative_amount", code: "INVALID", message: "invalid_amount" });
  if (d.retentionPercent && (!DECIMAL.test(d.retentionPercent) || Number(d.retentionPercent) > 100)) {
    errors.push({ field: "retention_percent", code: "OUT_OF_RANGE", message: "range_percent" });
  }
  return errors;
}

/** Remaining balance of an invoice, as a decimal string (no floating point drift on 2 decimals). */
export function invoiceBalance(i: Invoice): string {
  const cents = (s: string) => {
    const [a = "0", b = ""] = s.split(".");
    return BigInt(a) * 100n + BigInt((b + "00").slice(0, 2));
  };
  const rest = cents(i.total.amount) - cents(i.amountPaid || "0");
  const v = rest < 0n ? 0n : rest;
  return `${v / 100n}.${(v % 100n).toString().padStart(2, "0")}`;
}
