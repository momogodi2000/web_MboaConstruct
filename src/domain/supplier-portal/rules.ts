import { type FieldError } from "../shared/errors";
import { type CatalogInput, type ProfileInput, type QuotationInput, type Rfq } from "./types";

const DECIMAL = /^\d{1,12}(\.\d{1,2})?$/;
const QTY = /^\d{1,10}(\.\d{1,3})?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const req = (field: string): FieldError => ({ field, code: "required", message: "required" });
const bad = (field: string, code = "invalid"): FieldError => ({ field, code, message: code });

export function validateProfile(p: ProfileInput): FieldError[] {
  const e: FieldError[] = [];
  if (p.contactEmail.trim() && !EMAIL.test(p.contactEmail.trim())) e.push(bad("contact_email", "invalid_email"));
  if (p.contactPhone.trim() && !/^\+?[\d\s-]{6,20}$/.test(p.contactPhone.trim())) e.push(bad("contact_phone"));
  if (p.paymentTermsDays.trim() && (!/^\d{1,3}$/.test(p.paymentTermsDays.trim()) || Number(p.paymentTermsDays) > 365)) e.push(bad("payment_terms_days"));
  return e;
}

export function validateCatalogItem(i: CatalogInput): FieldError[] {
  const e: FieldError[] = [];
  if (!i.name.trim()) e.push(req("name"));
  else if (i.name.trim().length > 200) e.push(bad("name", "too_long"));
  if (!i.unit.trim()) e.push(req("unit"));
  if (!i.unitPrice.trim()) e.push(req("unit_price"));
  else if (!DECIMAL.test(i.unitPrice.trim()) || Number(i.unitPrice) <= 0) e.push(bad("unit_price"));
  if (i.minOrderQty.trim() && !QTY.test(i.minOrderQty.trim())) e.push(bad("min_order_qty"));
  if (i.leadTimeDays.trim() && (!/^\d{1,3}$/.test(i.leadTimeDays.trim()) || Number(i.leadTimeDays) > 365)) e.push(bad("lead_time_days"));
  return e;
}

/** A quotation can be sent while the request is open and before its deadline. */
export const canQuote = (rfq: Rfq, now: Date = new Date()) => rfq.status === "SENT" && new Date(rfq.deadline).getTime() > now.getTime();

export function validateQuotation(q: QuotationInput, today: string): FieldError[] {
  const e: FieldError[] = [];
  if (!q.totalAmount.trim()) e.push(req("total_amount"));
  else if (!DECIMAL.test(q.totalAmount.trim()) || Number(q.totalAmount) <= 0) e.push(bad("total_amount"));
  if (!q.paymentTerms.trim()) e.push(req("payment_terms"));
  if (!q.notes.trim()) e.push(req("notes"));
  if (q.validUntil && (!DAY.test(q.validUntil) || q.validUntil < today)) e.push(bad("valid_until"));
  if (q.deliveryDays.trim() && (!/^\d{1,3}$/.test(q.deliveryDays.trim()) || Number(q.deliveryDays) > 365)) e.push(bad("delivery_days"));
  return e;
}
