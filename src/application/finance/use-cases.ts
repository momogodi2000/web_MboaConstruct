import { type ProjectFinanceRepository } from "@/domain/finance/ports";
import { validateInvoiceDraft, validateWorkSituation } from "@/domain/finance/rules";
import { type Invoice, type InvoiceDraft, type PurchaseOrder, type WorkSituation, type WorkSituationDraft } from "@/domain/finance/types";
import { validateAmount } from "@/domain/platform/rules";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function projectFinanceUseCases(repo: ProjectFinanceRepository) {
  return {
    invoices: (page: number, status = "") => repo.invoices({ page, pageSize: PAGE, status: status || undefined }),
    async createInvoice(orgId: string, draft: InvoiceDraft) {
      const d = { ...draft, number: draft.number.trim(), notes: draft.notes.trim() };
      const errors = validateInvoiceDraft(d);
      if (errors.length) invalid(errors);
      return repo.createInvoice(orgId, d);
    },
    updateInvoiceNotes: (invoice: Invoice, notes: string) => repo.updateInvoiceNotes(invoice, notes.trim()),
    invoiceAction: (invoice: Invoice, action: "submit" | "approve" | "cancel") => repo.invoiceAction(invoice, action),
    async payInvoice(invoice: Invoice, amount: string, reference: string) {
      if (!validateAmount(amount.trim())) invalid([{ field: "amount", code: "INVALID", message: "invalid_amount" }]);
      return repo.payInvoice(invoice, amount.trim(), reference.trim());
    },
    situations: (page: number) => repo.situations({ page, pageSize: PAGE }),
    async createSituation(draft: WorkSituationDraft) {
      const d = { ...draft, cumulativeAmount: draft.cumulativeAmount.trim(), retentionPercent: draft.retentionPercent.trim() };
      const errors = validateWorkSituation(d);
      if (errors.length) invalid(errors);
      return repo.createSituation(d);
    },
    situationAction: (s: WorkSituation, action: "submit" | "approve" | "pay") => repo.situationAction(s, action),
    purchaseOrders: (page: number) => repo.purchaseOrders({ page, pageSize: PAGE }),
    approvePurchaseOrder: (p: PurchaseOrder) => repo.approvePurchaseOrder(p),
    payments: (page: number) => repo.payments({ page, pageSize: PAGE }),
  };
}

export type ProjectFinanceUseCases = ReturnType<typeof projectFinanceUseCases>;
