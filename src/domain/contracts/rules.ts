import { type FieldError } from "../shared/errors";
import { type Claim, type ClaimDecision, type ContractStatus, type Obligation } from "./types";

/** The 12 states, in lifecycle order (display order of the filter and the timeline). */
export const CONTRACT_STATUSES: readonly ContractStatus[] = [
  "DRAFT",
  "NEGOTIATION",
  "PENDING_APPROVAL",
  "APPROVED",
  "SIGNED",
  "ACTIVE",
  "SUSPENDED",
  "PRACTICAL_COMPLETION",
  "DEFECTS_LIABILITY",
  "FINAL_ACCOUNT",
  "CLOSED",
  "TERMINATED",
];

export const isOpenClaim = (c: Claim) => c.status === "SUBMITTED" || c.status === "UNDER_REVIEW";

/**
 * A decision is a person's: a written reason is always required, and a partial acceptance states
 * what is granted (amount or days). The software computes nothing about entitlement.
 */
export function validateClaimDecision(claim: Claim, d: ClaimDecision): FieldError[] {
  const e: FieldError[] = [];
  if (d.reason.trim().length < 10) e.push({ field: "reason", code: "required", message: "required" });
  if (d.outcome === "PARTIALLY_ACCEPTED") {
    const amount = d.amountGranted.trim();
    const days = d.daysGranted.trim();
    if (!amount && !days) e.push({ field: "amount_granted", code: "required", message: "required" });
    if (amount && (!/^\d{1,12}(\.\d{1,2})?$/.test(amount) || (claim.amountClaimed && Number(amount) >= Number(claim.amountClaimed.amount)))) e.push({ field: "amount_granted", code: "invalid", message: "invalid" });
    if (days && (!/^\d{1,4}$/.test(days) || (claim.daysClaimed != null && Number(days) >= claim.daysClaimed))) e.push({ field: "days_granted", code: "invalid", message: "invalid" });
  }
  return e;
}

export const isLateObligation = (o: Obligation, today: string) => o.status === "PENDING" && !!o.dueDate && o.dueDate < today;
