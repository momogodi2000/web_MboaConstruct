import { type Money } from "../shared/money";

export type SubscriptionStatus =
  | "TRIALING"
  | "ACTIVE"
  | "PAST_DUE"
  | "GRACE_PERIOD"
  | "READ_ONLY"
  | "PAUSED"
  | "CANCELLED"
  | "EXPIRED"
  | "SUSPENDED";

export interface SubscriptionDetail {
  readonly id: string;
  readonly planCode: string;
  readonly planName: string;
  readonly status: SubscriptionStatus;
  readonly billingCycle: "MONTHLY" | "YEARLY";
  readonly trialEndsAt: string | null;
  readonly currentPeriodStart: string;
  readonly currentPeriodEnd: string | null;
  /** Downgrade scheduled for the end of the period (empty when none). */
  readonly scheduledPlanCode: string | null;
  readonly scheduledAt: string | null;
  readonly cancelledAt: string | null;
  readonly cancellationReason: string;
  /** End of the grace period after a failed payment, as the server set it. */
  readonly gracePeriodEndsAt: string | null;
  /** End of the read-only period, as the server set it. */
  readonly readOnlyEndsAt: string | null;
}

export interface SubscriptionInvoice {
  readonly id: string;
  readonly number: string;
  readonly planName: string;
  readonly total: Money;
  readonly status: string;
  readonly dueDate: string;
  readonly paidAt: string | null;
  readonly periodStart: string;
  readonly periodEnd: string;
}

export interface UsageMeter {
  readonly id: string;
  readonly resource: string;
  readonly limit: number;
  readonly used: number;
}

export interface DesktopDevice {
  readonly id: string;
  readonly userEmail: string;
  readonly label: string;
  readonly platform: "windows" | "linux";
  readonly appVersion: string;
  readonly lastSeenAt: string | null;
  readonly isActive: boolean;
  readonly revokedAt: string | null;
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

export interface CheckoutStart {
  readonly checkoutUrl: string;
  readonly transactionId: string | null;
}

/** 80 % warning and 100 % block, as the entitlement engine applies them (v5 §10.3). */
export type UsageLevel = "ok" | "warning" | "exhausted" | "unlimited";

export function usageLevel(meter: UsageMeter): UsageLevel {
  if (meter.limit < 0) return "unlimited";
  if (meter.limit === 0) return meter.used > 0 ? "exhausted" : "ok";
  const ratio = meter.used / meter.limit;
  if (ratio >= 1) return "exhausted";
  if (ratio >= 0.8) return "warning";
  return "ok";
}

export const usagePercent = (meter: UsageMeter): number =>
  meter.limit <= 0 ? 0 : Math.min(100, Math.round((meter.used / meter.limit) * 100));

/** Subscription states in which the organization's data is read-only (data is never deleted). */
export const READ_ONLY_STATES: readonly SubscriptionStatus[] = ["READ_ONLY", "SUSPENDED", "EXPIRED", "CANCELLED", "PAUSED"];
