import { invalid } from "@/domain/shared/errors";
import { type SupplierPortalRepository } from "@/domain/supplier-portal/ports";
import { canQuote, validateCatalogItem, validateProfile, validateQuotation } from "@/domain/supplier-portal/rules";
import { type CatalogInput, type ProfileInput, type QuotationInput, type Rfq } from "@/domain/supplier-portal/types";

const PAGE = 20;
const today = () => new Date().toISOString().slice(0, 10);
const trimItem = (i: CatalogInput): CatalogInput => ({ ...i, sku: i.sku.trim(), name: i.name.trim(), description: i.description.trim(), unit: i.unit.trim(), unitPrice: i.unitPrice.trim(), minOrderQty: i.minOrderQty.trim(), leadTimeDays: i.leadTimeDays.trim() });

export function supplierPortalUseCases(repo: SupplierPortalRepository) {
  return {
    profile: () => repo.profile(),
    async updateProfile(input: ProfileInput) {
      const errors = validateProfile(input);
      if (errors.length) invalid(errors);
      return repo.updateProfile({ ...input, contactEmail: input.contactEmail.trim().toLowerCase(), contactPhone: input.contactPhone.trim(), paymentTermsDays: input.paymentTermsDays.trim() });
    },
    catalog: (page: number, search = "") => repo.catalog({ page, pageSize: PAGE, search: search.trim() || undefined }),
    async saveItem(id: string | null, input: CatalogInput) {
      const errors = validateCatalogItem(input);
      if (errors.length) invalid(errors);
      return id ? repo.updateItem(id, trimItem(input)) : repo.addItem(trimItem(input));
    },
    setAvailable: (id: string, available: boolean) => repo.setAvailable(id, available),
    removeItem: (id: string) => repo.removeItem(id),
    rfqs: () => repo.rfqs(),
    async quote(rfq: Rfq, input: QuotationInput, now: Date = new Date()) {
      if (!canQuote(rfq, now)) invalid([{ field: null, code: "rfq_closed", message: "rfq_closed" }]);
      const errors = validateQuotation(input, today());
      if (errors.length) invalid(errors);
      return repo.submitQuotation(rfq.id, { ...input, totalAmount: input.totalAmount.trim(), paymentTerms: input.paymentTerms.trim(), notes: input.notes.trim() });
    },
  };
}
