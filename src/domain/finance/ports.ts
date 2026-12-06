import { type Page, type PageQuery } from "../shared/page";
import { type Invoice, type InvoiceDraft, type PaymentRecord, type PurchaseOrder, type WorkSituation, type WorkSituationDraft } from "./types";

export interface ProjectFinanceRepository {
  invoices(query: PageQuery & { status?: string; projectId?: string }): Promise<Page<Invoice>>;
  createInvoice(orgId: string, draft: InvoiceDraft): Promise<Invoice>;
  /** PATCH with If-Match: a stale version is a conflict. */
  updateInvoiceNotes(invoice: Invoice, notes: string): Promise<Invoice>;
  invoiceAction(invoice: Invoice, action: "submit" | "approve" | "cancel"): Promise<Invoice>;
  payInvoice(invoice: Invoice, amount: string, reference: string): Promise<Invoice>;
  situations(query: PageQuery): Promise<Page<WorkSituation>>;
  createSituation(draft: WorkSituationDraft): Promise<WorkSituation>;
  situationAction(s: WorkSituation, action: "submit" | "approve" | "pay"): Promise<WorkSituation>;
  purchaseOrders(query: PageQuery): Promise<Page<PurchaseOrder>>;
  approvePurchaseOrder(p: PurchaseOrder): Promise<PurchaseOrder>;
  payments(query: PageQuery): Promise<Page<PaymentRecord>>;
}
