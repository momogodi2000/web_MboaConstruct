import { type FieldError } from "../shared/errors";
import { type SubscriptionDetail, type SubscriptionStatus } from "./types";

/**
 * Billing portal states (Wave 5). The web only reads what the server says: status and dates come
 * from the subscription; no proration, refund or notice period is computed or promised here.
 */
export type BillingAlertKind = "trial" | "past_due" | "grace" | "read_only" | "paused" | "cancelled" | "expired" | "suspended";

export interface BillingAlert {
  readonly kind: BillingAlertKind;
  /** Server date the state lasts until, when the server gives one. */
  readonly until: string | null;
  /** What the admin can do from the portal: pay the current plan, take a plan again, or contact us. */
  readonly action: "pay" | "reactivate" | "contact" | null;
  readonly tone: "info" | "warning" | "danger";
}

export function billingAlert(s: SubscriptionDetail | null): BillingAlert | null {
  if (!s) return null;
  switch (s.status) {
    case "TRIALING":
      return { kind: "trial", until: s.trialEndsAt, action: null, tone: "info" };
    case "PAST_DUE":
      return { kind: "past_due", until: s.gracePeriodEndsAt, action: "pay", tone: "danger" };
    case "GRACE_PERIOD":
      return { kind: "grace", until: s.gracePeriodEndsAt, action: "pay", tone: "warning" };
    case "READ_ONLY":
      return { kind: "read_only", until: s.readOnlyEndsAt, action: "pay", tone: "danger" };
    case "PAUSED":
      return { kind: "paused", until: null, action: "contact", tone: "info" };
    case "CANCELLED":
      return { kind: "cancelled", until: s.currentPeriodEnd, action: "reactivate", tone: "warning" };
    case "EXPIRED":
      return { kind: "expired", until: null, action: "reactivate", tone: "danger" };
    case "SUSPENDED":
      return { kind: "suspended", until: null, action: "contact", tone: "danger" };
    default:
      return null;
  }
}

const CANCELLABLE: readonly SubscriptionStatus[] = ["TRIALING", "ACTIVE", "PAST_DUE", "GRACE_PERIOD"];

/** Cancellation is offered only on a running subscription; the server decides what follows. */
export const canCancel = (s: SubscriptionDetail | null): boolean => !!s && !s.cancelledAt && CANCELLABLE.includes(s.status);

/** Paying again for the plan already held (failed payment, read-only, reactivation). */
export const canPayCurrentPlan = (s: SubscriptionDetail | null): boolean => {
  const a = billingAlert(s);
  return !!a && (a.action === "pay" || a.action === "reactivate");
};

export const CANCEL_REASON_MAX = 500;

/** The contract caps the reason at 500 characters; we ask for one so the team can follow up. */
export function validateCancellation(reason: string, confirmed: boolean): FieldError[] {
  const e: FieldError[] = [];
  const r = reason.trim();
  if (r.length < 5) e.push({ field: "reason", code: "required", message: "required" });
  else if (r.length > CANCEL_REASON_MAX) e.push({ field: "reason", code: "too_long", message: "too_long" });
  if (!confirmed) e.push({ field: "confirm", code: "required", message: "required" });
  return e;
}
