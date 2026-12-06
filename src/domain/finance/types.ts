import { type Money } from "../shared/money";
import { type Versioned } from "../shared/versioned";

/** Project finance shared with partners (M6): invoices, work statements, purchase orders, payments. */

export type InvoiceStatus = "draft" | "submitted" | "approved" | "partially_paid" | "paid" | "overdue" | "cancelled";

export interface Invoice extends Versioned {
  readonly id: string;
  readonly number: string;
  readonly type: "outgoing" | "incoming";
  readonly status: InvoiceStatus;
  readonly invoiceDate: string;
  readonly dueDate: string;
  readonly total: Money;
  readonly amountPaid: string;
  readonly notes: string;
  readonly projectId: string | null;
  readonly supplierId: string | null;
  readonly paymentReference: string;
}

export interface InvoiceDraft {
  readonly number: string;
  readonly invoiceDate: string;
  readonly dueDate: string;
  readonly type: "outgoing" | "incoming";
  readonly projectId: string;
  readonly notes: string;
}

export type WorkSituationStatus = "draft" | "submitted" | "approved" | "paid" | "cancelled";

export interface WorkSituation extends Versioned {
  readonly id: string;
  readonly number: string;
  readonly projectId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly cumulative: Money;
  readonly currentPeriod: Money;
  readonly retentionPercent: string;
  readonly netDue: Money;
  readonly status: WorkSituationStatus;
}

export interface WorkSituationDraft {
  readonly projectId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly cumulativeAmount: string;
  readonly retentionPercent: string;
}

export type PurchaseOrderStatus = "draft" | "submitted" | "pending_second_approval" | "approved" | "sent" | "partial" | "received" | "cancelled";

export interface PurchaseOrder extends Versioned {
  readonly id: string;
  readonly number: string;
  readonly status: PurchaseOrderStatus;
  readonly orderDate: string;
  readonly expectedDelivery: string | null;
  readonly total: Money;
  readonly projectId: string | null;
  readonly supplierId: string;
  readonly requiresSecondApproval: boolean;
}

export interface PaymentRecord {
  readonly id: string;
  readonly amount: Money;
  readonly status: string;
  readonly method: string;
  readonly provider: string;
  readonly reference: string;
  readonly initiatedAt: string;
  readonly completedAt: string | null;
}
