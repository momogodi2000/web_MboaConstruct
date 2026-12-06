/**
 * M11-02 — supplier side of the marketplace: the supplier's own profile, catalogue and the
 * requests for quotation sent to them (contract: /api/v1/procurement/supplier-portal/…).
 */
export type BusinessType = "INDIVIDUAL" | "SME" | "LARGE" | "GOVERNMENT";
export type FormalityStatus = "REGISTERED" | "PARTIALLY_REGISTERED" | "INFORMAL" | "UNVERIFIED";

export interface SupplierProfile {
  readonly id: string;
  readonly name: string;
  readonly businessType: BusinessType | null;
  readonly registrationNumber: string;
  readonly taxId: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly address: string;
  readonly city: string;
  readonly regionName: string;
  readonly paymentTermsDays: number | null;
  readonly isApproved: boolean;
  readonly rating: string | null;
  readonly formalityStatus: FormalityStatus | null;
}

/** Fields the supplier may change on the web (approval, rating and formality are not theirs). */
export interface ProfileInput {
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly address: string;
  readonly city: string;
  readonly paymentTermsDays: string;
}

export interface CatalogItem {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly unit: string;
  readonly unitPrice: string;
  readonly currency: string;
  readonly minOrderQty: string;
  readonly leadTimeDays: number | null;
  readonly isAvailable: boolean;
}

export interface CatalogInput {
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly unit: string;
  readonly unitPrice: string;
  readonly minOrderQty: string;
  readonly leadTimeDays: string;
  readonly isAvailable: boolean;
}

export type RfqStatus = "DRAFT" | "SENT" | "CLOSED" | "CANCELLED";

export interface Rfq {
  readonly id: string;
  readonly reference: string;
  readonly title: string;
  readonly description: string;
  readonly category: string;
  readonly deliveryLocation: string;
  readonly deadline: string;
  readonly status: RfqStatus;
}

export interface QuotationInput {
  readonly totalAmount: string;
  readonly validUntil: string;
  readonly deliveryDays: string;
  readonly paymentTerms: string;
  readonly notes: string;
}

export type QuotationStatus = "SUBMITTED" | "UNDER_REVIEW" | "SELECTED" | "REJECTED";

export interface Quotation {
  readonly id: string;
  readonly reference: string;
  readonly rfqId: string;
  readonly totalAmount: string;
  readonly currency: string;
  readonly status: QuotationStatus;
}
