import { type Page, type PageQuery } from "../shared/page";
import { type CatalogInput, type CatalogItem, type ProfileInput, type Quotation, type QuotationInput, type Rfq, type SupplierProfile } from "./types";

export interface SupplierPortalRepository {
  profile(): Promise<SupplierProfile>;
  updateProfile(input: ProfileInput): Promise<SupplierProfile>;
  catalog(query: PageQuery): Promise<Page<CatalogItem>>;
  addItem(input: CatalogInput): Promise<CatalogItem>;
  updateItem(id: string, input: CatalogInput): Promise<CatalogItem>;
  setAvailable(id: string, available: boolean): Promise<CatalogItem>;
  removeItem(id: string): Promise<void>;
  rfqs(): Promise<Rfq[]>;
  submitQuotation(rfqId: string, input: QuotationInput): Promise<Quotation>;
}
