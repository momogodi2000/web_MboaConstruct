import { type Money } from "../shared/money";

/**
 * Approval inbox (Wave 3 workflow engine). One item per pending step that waits on the user,
 * across every approvable record the contract already has an `approve/` action for.
 */
export type ApprovalKind =
  | "INVOICE"
  | "EXPENSE"
  | "ESTIMATION"
  | "WORK_SITUATION"
  | "PURCHASE_ORDER"
  | "LEAVE_REQUEST"
  | "DOCUMENT"
  | "AMENDMENT"
  | "HSE_PLAN"
  | "DAILY_REPORT"
  | "SUPPLIER";

export type ApprovalState = "PENDING" | "APPROVED" | "REJECTED" | "RETURNED" | "CANCELLED";

export type Decision = "APPROVE" | "REJECT" | "RETURN";

/** Why the server says the user cannot decide this step (separation of duties, plan, step). */
export type DecisionBlock = "SELF_APPROVAL" | "NOT_ASSIGNED" | "ALREADY_DECIDED" | "READ_ONLY";

export interface ApprovalHistoryEntry {
  readonly step: number;
  readonly stepName: string;
  readonly actorName: string;
  readonly decision: Decision | "SUBMITTED";
  readonly comment: string;
  readonly at: string;
}

export interface ApprovalItem {
  readonly id: string;
  readonly kind: ApprovalKind;
  readonly objectId: string;
  readonly reference: string;
  readonly title: string;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly requestedById: string;
  readonly requestedByName: string;
  readonly requestedAt: string;
  readonly dueAt: string | null;
  /** Decimal string and currency, as the API sends money (never a float). */
  readonly amount: Money | null;
  /** 1-based step currently waiting, out of `steps` (1 on single-step plans). */
  readonly step: number;
  readonly steps: number;
  readonly stepName: string;
  readonly state: ApprovalState;
  readonly canDecide: boolean;
  readonly blockedBy: DecisionBlock | null;
  readonly version: number;
  readonly history: readonly ApprovalHistoryEntry[];
}

export interface InboxFilters {
  readonly state: "PENDING" | "DECIDED";
  readonly kind?: ApprovalKind;
  readonly projectId?: string;
}
