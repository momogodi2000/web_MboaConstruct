import { type Money } from "../shared/money";

/**
 * M16 Contract and commercial management (proposed module; planned `apps/contracts`, Wave 4).
 * Amendments, penalties and guarantees stay in M13 (contract endpoints) and are linked, not
 * rebuilt. Legal entitlement is never decided by the software: every claim outcome is a
 * person's decision, recorded with its reason.
 */
export type ContractStatus =
  | "DRAFT"
  | "NEGOTIATION"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "SIGNED"
  | "ACTIVE"
  | "SUSPENDED"
  | "PRACTICAL_COMPLETION"
  | "DEFECTS_LIABILITY"
  | "FINAL_ACCOUNT"
  | "CLOSED"
  | "TERMINATED";

export type ContractKind = "CLIENT" | "SUBCONTRACT" | "SUPPLY" | "SERVICE";

export interface Contract {
  readonly id: string;
  readonly reference: string;
  readonly title: string;
  readonly kind: ContractKind;
  readonly counterparty: string;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly value: Money | null;
  readonly status: ContractStatus;
  readonly startDate: string | null;
  readonly endDate: string | null;
  /** Transitions the server allows the user from the current state. */
  readonly allowedTransitions: readonly ContractStatus[];
  readonly version: number;
}

export type ClaimType = "EXTENSION_OF_TIME" | "ADDITIONAL_COST" | "VARIATION" | "DISPUTE";
export type ClaimStatus = "SUBMITTED" | "UNDER_REVIEW" | "ACCEPTED" | "PARTIALLY_ACCEPTED" | "REJECTED" | "WITHDRAWN";

export interface Claim {
  readonly id: string;
  readonly contractId: string;
  readonly reference: string;
  readonly type: ClaimType;
  readonly title: string;
  readonly status: ClaimStatus;
  readonly amountClaimed: Money | null;
  readonly daysClaimed: number | null;
  readonly amountGranted: Money | null;
  readonly daysGranted: number | null;
  readonly submittedAt: string;
  readonly decidedByName: string | null;
  readonly decisionReason: string;
  readonly canDecide: boolean;
}

export interface ClaimDecision {
  readonly outcome: "ACCEPTED" | "PARTIALLY_ACCEPTED" | "REJECTED";
  readonly reason: string;
  readonly amountGranted: string;
  readonly daysGranted: string;
}

export type ObligationStatus = "PENDING" | "MET" | "LATE" | "WAIVED";

export interface Obligation {
  readonly id: string;
  readonly contractId: string;
  readonly title: string;
  readonly party: "US" | "COUNTERPARTY";
  readonly dueDate: string | null;
  readonly status: ObligationStatus;
}
