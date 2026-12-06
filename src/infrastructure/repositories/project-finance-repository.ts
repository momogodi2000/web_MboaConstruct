import { type ProjectFinanceRepository } from "@/domain/finance/ports";
import { type Invoice, type InvoiceDraft, type PaymentRecord, type PurchaseOrder, type WorkSituation, type WorkSituationDraft } from "@/domain/finance/types";
import { type PageQuery } from "@/domain/shared/page";
import { ifMatch } from "@/domain/shared/versioned";
import { type ApiClient, call } from "../api/client";
import { type components } from "../api/schema.generated";
import { str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];

const money = (amount: string | null | undefined, currency: string | null | undefined) => ({ amount: str(amount, "0"), currency: str(currency, "XAF") || "XAF" });

export const toInvoice = (i: S["Invoice"]): Invoice => ({
  id: i.id,
  number: i.invoice_number,
  type: i.invoice_type === "incoming" ? "incoming" : "outgoing",
  status: i.status,
  invoiceDate: i.invoice_date,
  dueDate: i.due_date,
  total: money(i.total_amount, i.currency),
  amountPaid: str(i.amount_paid, "0"),
  notes: str(i.notes),
  projectId: strOrNull(i.project),
  supplierId: strOrNull(i.supplier),
  paymentReference: str(i.payment_reference),
  version: i.version,
});

export const toSituation = (s: S["WorkSituation"]): WorkSituation => ({
  id: s.id,
  number: s.situation_number,
  projectId: s.project,
  periodStart: s.period_start,
  periodEnd: s.period_end,
  cumulative: money(s.cumulative_amount, "XAF"),
  currentPeriod: money(s.current_period_amount, "XAF"),
  retentionPercent: str(s.retention_percent, "0"),
  netDue: money(s.net_amount_due, "XAF"),
  status: s.status,
  version: s.version,
});

export const toPurchaseOrder = (p: S["FinancePurchaseOrder"]): PurchaseOrder => ({
  id: p.id,
  number: p.po_number,
  status: p.status,
  orderDate: p.order_date,
  expectedDelivery: strOrNull(p.expected_delivery_date),
  total: money(p.total_amount, p.currency),
  projectId: strOrNull(p.project),
  supplierId: p.supplier,
  requiresSecondApproval: p.requires_second_approval ?? false,
  version: p.version,
});

export const toPayment = (p: S["PaymentTransaction"]): PaymentRecord => ({
  id: p.id,
  amount: money(p.amount, p.currency),
  status: str(p.status_v5) || p.status,
  method: p.payment_method,
  provider: p.provider,
  reference: str(p.invoice_reference),
  initiatedAt: p.initiated_at,
  completedAt: strOrNull(p.completed_at),
});

const list = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize, search: q.search });

export class HttpProjectFinanceRepository implements ProjectFinanceRepository {
  constructor(private readonly api: ApiClient) {}

  async invoices(q: PageQuery & { status?: string; projectId?: string }) {
    const query = { page: q.page, page_size: q.pageSize, status: q.status as S["InvoiceStatusEnum"] | undefined, project: q.projectId };
    return toPage(await call(this.api.GET("/api/v1/invoices/", { params: { query } })), toInvoice);
  }

  async createInvoice(orgId: string, d: InvoiceDraft) {
    const body: S["InvoiceRequest"] = {
      organization: orgId,
      invoice_number: d.number,
      invoice_date: d.invoiceDate,
      due_date: d.dueDate,
      invoice_type: d.type,
      project: d.projectId || null,
      notes: d.notes,
    };
    return toInvoice(await call(this.api.POST("/api/v1/invoices/", { body })));
  }

  async updateInvoiceNotes(invoice: Invoice, notes: string) {
    return toInvoice(
      await call(this.api.PATCH("/api/v1/invoices/{id}/", { params: { path: { id: invoice.id } }, body: { notes }, headers: { "If-Match": ifMatch(invoice) } })),
    );
  }

  async invoiceAction(invoice: Invoice, action: "submit" | "approve" | "cancel") {
    const opts = { params: { path: { id: invoice.id } } };
    const r =
      action === "submit"
        ? await call(this.api.POST("/api/v1/invoices/{id}/submit/", opts))
        : action === "approve"
          ? await call(this.api.POST("/api/v1/invoices/{id}/approve/", opts))
          : await call(this.api.POST("/api/v1/invoices/{id}/cancel/", opts));
    return toInvoice(r);
  }

  async payInvoice(invoice: Invoice, amount: string, reference: string) {
    return toInvoice(await call(this.api.POST("/api/v1/invoices/{id}/pay/", { params: { path: { id: invoice.id } }, body: { amount, payment_reference: reference } })));
  }

  async situations(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/work-situations/", { params: { query: list(q) } })), toSituation);
  }

  async createSituation(d: WorkSituationDraft) {
    const body: S["WorkSituationRequest"] = {
      project: d.projectId,
      period_start: d.periodStart,
      period_end: d.periodEnd,
      cumulative_amount: d.cumulativeAmount,
      retention_percent: d.retentionPercent || undefined,
    };
    return toSituation(await call(this.api.POST("/api/v1/work-situations/", { body })));
  }

  async situationAction(s: WorkSituation, action: "submit" | "approve" | "pay") {
    const opts = { params: { path: { id: s.id } } };
    const r =
      action === "submit"
        ? await call(this.api.POST("/api/v1/work-situations/{id}/submit/", opts))
        : action === "approve"
          ? await call(this.api.POST("/api/v1/work-situations/{id}/approve/", opts))
          : await call(this.api.POST("/api/v1/work-situations/{id}/pay/", opts));
    return toSituation(r);
  }

  async purchaseOrders(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/purchase-orders/", { params: { query: list(q) } })), toPurchaseOrder);
  }

  async approvePurchaseOrder(p: PurchaseOrder) {
    return toPurchaseOrder(await call(this.api.POST("/api/v1/purchase-orders/{id}/approve/", { params: { path: { id: p.id } } })));
  }

  async payments(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/payments/", { params: { query: list(q) } })), toPayment);
  }
}
