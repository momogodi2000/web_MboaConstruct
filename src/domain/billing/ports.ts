import { type Page, type PageQuery } from "../shared/page";
import {
  type CheckoutStart,
  type DesktopDevice,
  type PaymentRecord,
  type SubscriptionDetail,
  type SubscriptionInvoice,
  type UsageMeter,
} from "./types";

export interface CheckoutRequest {
  readonly planCode: string;
  readonly billingCycle: "MONTHLY" | "YEARLY";
  readonly method: "mobile_money" | "card";
  readonly phone?: string;
  readonly countryCode: string;
  readonly returnUrl: string;
}

export interface BillingRepository {
  subscription(orgId: string): Promise<SubscriptionDetail | null>;
  invoices(orgId: string, query: PageQuery): Promise<Page<SubscriptionInvoice>>;
  usage(orgId: string): Promise<UsageMeter[]>;
  devices(orgId: string): Promise<DesktopDevice[]>;
  revokeDevice(orgId: string, deviceId: string, reason: string): Promise<DesktopDevice>;
  payments(query: PageQuery): Promise<Page<PaymentRecord>>;
  /** Quote is not typed in the contract (gap): returned as a list of label/value lines. */
  quote(orgId: string, planCode: string, billingCycle: "MONTHLY" | "YEARLY"): Promise<Record<string, unknown>>;
  checkout(orgId: string, request: CheckoutRequest): Promise<CheckoutStart>;
  /** Downgrades take effect at the end of the paid period. */
  scheduleDowngrade(orgId: string, planCode: string, billingCycle: "MONTHLY" | "YEARLY"): Promise<void>;
  cancelDowngrade(orgId: string): Promise<void>;
  /** The server applies the contract terms; nothing is computed on the client. */
  cancel(orgId: string, reason: string): Promise<SubscriptionDetail>;
  /** Asks the backend for the authoritative payment status (never trust the redirect). */
  verifyPayment(paymentId: string): Promise<PaymentRecord>;
}
