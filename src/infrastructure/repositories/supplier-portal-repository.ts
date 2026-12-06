import { type Page, type PageQuery } from "@/domain/shared/page";
import { type SupplierPortalRepository } from "@/domain/supplier-portal/ports";
import { type BusinessType, type CatalogInput, type CatalogItem, type FormalityStatus, type ProfileInput, type Quotation, type QuotationInput, type Rfq, type SupplierProfile } from "@/domain/supplier-portal/types";
import { type ApiClient, call } from "../api/client";
import { type components } from "../api/schema.generated";
import { toPage } from "./mappers";

type S = components["schemas"];

const toProfile = (p: S["SupplierProfile"]): SupplierProfile => ({
  id: p.id,
  name: p.name,
  businessType: (p.business_type ?? null) as BusinessType | null,
  registrationNumber: p.registration_number ?? "",
  taxId: p.tax_id ?? "",
  contactName: p.contact_name ?? "",
  contactEmail: p.contact_email ?? "",
  contactPhone: p.contact_phone ?? "",
  address: p.address ?? "",
  city: p.city ?? "",
  regionName: p.region_name ?? "",
  paymentTermsDays: p.payment_terms_days ?? null,
  isApproved: p.is_approved,
  rating: p.rating,
  formalityStatus: (p.formality_status ?? null) as FormalityStatus | null,
});

export const toCatalogItem = (i: S["SupplierCatalogItem"]): CatalogItem => ({
  id: i.id,
  sku: i.sku ?? "",
  name: i.name,
  description: i.description ?? "",
  unit: i.unit,
  unitPrice: i.unit_price,
  currency: i.currency ?? "XAF",
  minOrderQty: i.min_order_qty ?? "",
  leadTimeDays: i.lead_time_days ?? null,
  isAvailable: i.is_available ?? true,
});

const toRfq = (r: S["RFQ"]): Rfq => ({ id: r.id, reference: r.reference, title: r.title, description: r.description ?? "", category: r.category ?? "", deliveryLocation: r.delivery_location ?? "", deadline: r.deadline, status: r.status });

const toQuotation = (q: S["SupplierQuotation"]): Quotation => ({ id: q.id, reference: q.reference ?? "", rfqId: q.rfq, totalAmount: q.total_amount, currency: q.currency ?? "XAF", status: q.status });

const itemBody = (i: CatalogInput): S["SupplierCatalogItemRequest"] => ({
  sku: i.sku,
  name: i.name,
  description: i.description,
  unit: i.unit,
  unit_price: i.unitPrice,
  ...(i.minOrderQty ? { min_order_qty: i.minOrderQty } : {}),
  ...(i.leadTimeDays ? { lead_time_days: Number(i.leadTimeDays) } : {}),
  is_available: i.isAvailable,
});

export class HttpSupplierPortalRepository implements SupplierPortalRepository {
  constructor(private readonly api: ApiClient) {}
  async profile() {
    return toProfile(await call(this.api.GET("/api/v1/procurement/supplier-portal/profile/")));
  }
  async updateProfile(p: ProfileInput) {
    // PATCH is partial; the generated type marks defaulted fields as required, so only the fields edited here are sent.
    const body: Partial<S["PatchedSupplierPortalProfileRequest"]> = {
      contact_name: p.contactName.trim(),
      contact_email: p.contactEmail,
      contact_phone: p.contactPhone,
      address: p.address.trim(),
      city: p.city.trim(),
      ...(p.paymentTermsDays ? { payment_terms_days: Number(p.paymentTermsDays) } : {}),
    };
    return toProfile(await call(this.api.PATCH("/api/v1/procurement/supplier-portal/profile/", { body: body as S["PatchedSupplierPortalProfileRequest"] })));
  }
  async catalog(q: PageQuery): Promise<Page<CatalogItem>> {
    return toPage(await call(this.api.GET("/api/v1/procurement/supplier-portal/catalog/", { params: { query: { page: q.page, page_size: q.pageSize, search: q.search } } })), toCatalogItem);
  }
  async addItem(i: CatalogInput) {
    return toCatalogItem(await call(this.api.POST("/api/v1/procurement/supplier-portal/catalog/", { body: itemBody(i) })));
  }
  async updateItem(id: string, i: CatalogInput) {
    return toCatalogItem(await call(this.api.PUT("/api/v1/procurement/supplier-portal/catalog/{id}/", { params: { path: { id } }, body: itemBody(i) })));
  }
  async setAvailable(id: string, available: boolean) {
    return toCatalogItem(await call(this.api.PATCH("/api/v1/procurement/supplier-portal/catalog/{id}/", { params: { path: { id } }, body: { is_available: available } })));
  }
  async removeItem(id: string) {
    await call(this.api.DELETE("/api/v1/procurement/supplier-portal/catalog/{id}/", { params: { path: { id } } }));
  }
  async rfqs() {
    return (await call(this.api.GET("/api/v1/procurement/supplier-portal/rfqs/"))).map(toRfq);
  }
  async submitQuotation(rfqId: string, q: QuotationInput) {
    const body: S["SupplierPortalQuotationSubmitRequest"] = {
      total_amount: q.totalAmount,
      valid_until: q.validUntil || null,
      delivery_days: q.deliveryDays ? Number(q.deliveryDays) : null,
      payment_terms: q.paymentTerms,
      notes: q.notes,
    };
    return toQuotation(await call(this.api.POST("/api/v1/procurement/supplier-portal/rfqs/{rfq_id}/submit-quotation/", { params: { path: { rfq_id: rfqId } }, body })));
  }
}
