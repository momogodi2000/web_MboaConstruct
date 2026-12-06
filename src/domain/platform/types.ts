import { type Money } from "../shared/money";

/** Super Admin console (WE §6.1). Web-only, ConstructEase staff. */

export type PlatformSubRole = "platform_owner" | "finance_manager" | "support_agent" | "content_moderator" | "release_manager" | "analyst" | "sales";

export interface PlatformOrganization {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly country: string;
  readonly currency: string;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface ConsoleTransaction {
  readonly id: string;
  readonly amount: Money;
  readonly status: string;
  readonly method: string;
  readonly provider: string;
  readonly organizationName: string;
  readonly reference: string;
  readonly refunded: string;
  readonly isReconciled: boolean;
  readonly failureReason: string;
  readonly initiatedAt: string;
}

export type RefundStatus = "requested" | "pending_second_approval" | "processing" | "succeeded" | "failed" | "manual_required";

export interface Refund {
  readonly id: string;
  readonly paymentId: string;
  readonly provider: string;
  readonly amount: Money;
  readonly reason: string;
  readonly status: RefundStatus;
  readonly requiresSecondApproval: boolean;
  readonly requestedBy: string | null;
  readonly secondApprovedAt: string | null;
  readonly completedAt: string | null;
  readonly createdAt: string;
}

export interface Release {
  readonly id: string;
  readonly version: string;
  readonly platform: "windows" | "linux";
  readonly channel: "stable" | "beta";
  readonly downloadUrl: string;
  readonly sha256: string;
  readonly sizeBytes: number;
  readonly minSupportedVersion: string;
  readonly changelogFr: string;
  readonly changelogEn: string;
  readonly signed: boolean;
  readonly publishedAt: string | null;
  readonly revokedAt: string | null;
  readonly createdAt: string;
}

export type ReleaseInput = Omit<Release, "id" | "signed" | "publishedAt" | "revokedAt" | "createdAt">;

export type CouponKind = "PROMO" | "FOUNDING" | "NONPROFIT" | "REFERRAL" | "PARTNER";

export interface Coupon {
  readonly id: string;
  readonly code: string;
  readonly kind: CouponKind;
  readonly description: string;
  readonly percentOff: string | null;
  readonly freeDays: number | null;
  readonly durationMonths: number | null;
  readonly maxRedemptions: number | null;
  readonly redeemedCount: number;
  readonly validUntil: string | null;
  readonly isActive: boolean;
}

export interface CouponInput {
  readonly code: string;
  readonly kind: CouponKind;
  readonly description: string;
  readonly percentOff?: string;
  readonly freeDays?: number;
  readonly durationMonths?: number;
  readonly maxRedemptions?: number;
  readonly validUntil?: string;
}

export interface EntitlementOverride {
  readonly id: string;
  readonly organizationId: string;
  readonly featureId: string;
  readonly metricKey: string;
  readonly grantAccess: boolean | null;
  readonly limitOverride: number | null;
  readonly reason: string;
  readonly expiresAt: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
}

export interface OverrideInput {
  readonly organizationId: string;
  readonly featureId?: string;
  readonly metricKey?: string;
  readonly grantAccess?: boolean;
  readonly limitOverride?: number;
  readonly reason: string;
  readonly expiresAt?: string;
}

export interface PaymentKillSwitch {
  readonly id: string;
  readonly provider: string;
  readonly method: string;
  readonly country: string;
  readonly organizationId: string | null;
  readonly isActive: boolean;
  readonly reason: string;
  readonly expiresAt: string | null;
  readonly createdAt: string;
}

export interface KillSwitchInput {
  readonly provider?: string;
  readonly method?: string;
  readonly country?: string;
  readonly reason: string;
  readonly expiresAt?: string;
}

export interface FeatureAvailabilityInput {
  readonly temporarilyUnavailable: boolean;
  readonly noteFr: string;
  readonly noteEn: string;
}

export interface DeletionRequest {
  readonly id: string;
  readonly userId: string;
  readonly reason: string;
  readonly status: "pending" | "completed" | "rejected" | "cancelled";
  readonly requestedAt: string;
  readonly resolvedAt: string | null;
  readonly resolutionNote: string;
}

export interface Backup {
  readonly id: string;
  readonly kind: "scheduled" | "manual" | "safety_snapshot";
  readonly status: "pending" | "in_progress" | "success" | "failed" | "corrupted" | "deleted";
  readonly databaseName: string;
  readonly sizeBytes: number;
  readonly isEncrypted: boolean;
  readonly checksum: string;
  readonly finishedAt: string | null;
  readonly errorMessage: string;
  readonly createdAt: string;
}

export interface Proforma {
  readonly id: string;
  readonly number: string;
  readonly organizationId: string;
  readonly planCode: string;
  readonly amount: Money;
  readonly method: string;
  readonly status: "ISSUED" | "PROOF_SUBMITTED" | "AWAITING_SECOND_APPROVAL" | "PAID" | "REJECTED" | "CANCELLED" | "EXPIRED";
  readonly billingName: string;
  readonly validUntil: string;
  readonly amountReceived: string | null;
}

/** Health probes: the contract leaves these bodies untyped, so they are shown as key/values. */
export interface HealthReport {
  readonly ready: boolean;
  readonly checks: Readonly<Record<string, string>>;
}
