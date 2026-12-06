import { type Page, type PageQuery } from "../shared/page";
import {
  type Backup,
  type ConsoleTransaction,
  type Coupon,
  type CouponInput,
  type DeletionRequest,
  type EntitlementOverride,
  type FeatureAvailabilityInput,
  type HealthReport,
  type KillSwitchInput,
  type OverrideInput,
  type PaymentKillSwitch,
  type PlatformOrganization,
  type Proforma,
  type Refund,
  type Release,
  type ReleaseInput,
} from "./types";

export interface PlatformRepository {
  organizations(query: PageQuery): Promise<Page<PlatformOrganization>>;
  transactions(query: PageQuery): Promise<Page<ConsoleTransaction>>;
  refunds(query: PageQuery): Promise<Page<Refund>>;
  secondApproveRefund(id: string): Promise<Refund>;
  completeRefund(id: string, providerRefundId: string): Promise<Refund>;
  proformas(query: PageQuery & { status?: string }): Promise<Page<Proforma>>;
  validateProforma(id: string, amountReceived: string): Promise<Proforma>;
  rejectProforma(id: string, reason: string): Promise<Proforma>;
  coupons(query: PageQuery): Promise<Page<Coupon>>;
  createCoupon(input: CouponInput): Promise<Coupon>;
  setCouponActive(id: string, active: boolean): Promise<Coupon>;
  killSwitches(query: PageQuery): Promise<Page<PaymentKillSwitch>>;
  createKillSwitch(input: KillSwitchInput): Promise<PaymentKillSwitch>;
  setKillSwitchActive(id: string, active: boolean): Promise<PaymentKillSwitch>;
  releases(query: PageQuery): Promise<Page<Release>>;
  createRelease(input: ReleaseInput): Promise<Release>;
  publishRelease(id: string): Promise<Release>;
  revokeRelease(id: string): Promise<Release>;
  setFeatureAvailability(featureId: string, input: FeatureAvailabilityInput): Promise<void>;
  overrides(query: PageQuery): Promise<Page<EntitlementOverride>>;
  createOverride(input: OverrideInput): Promise<EntitlementOverride>;
  deleteOverride(id: string): Promise<void>;
  revokeDevice(id: string, reason: string): Promise<void>;
  deletionRequests(query: PageQuery): Promise<Page<DeletionRequest>>;
  resolveDeletion(id: string, status: "completed" | "rejected", note: string): Promise<DeletionRequest>;
  backups(query: PageQuery): Promise<Page<Backup>>;
  backupStatus(): Promise<Record<string, unknown>>;
  startBackup(): Promise<Backup>;
  health(): Promise<HealthReport>;
  paymentsHealth(): Promise<Record<string, unknown>>;
}
