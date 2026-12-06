import { type FieldError } from "../shared/errors";
import { type ApprovalItem, type ApprovalKind, type Decision } from "./types";

export const APPROVAL_KINDS: readonly ApprovalKind[] = [
  "INVOICE",
  "EXPENSE",
  "ESTIMATION",
  "WORK_SITUATION",
  "PURCHASE_ORDER",
  "LEAVE_REQUEST",
  "DOCUMENT",
  "AMENDMENT",
  "HSE_PLAN",
  "DAILY_REPORT",
  "SUPPLIER",
];

export const DECISIONS: readonly Decision[] = ["APPROVE", "RETURN", "REJECT"];

export const COMMENT_MIN = 5;
export const COMMENT_MAX = 1000;

/**
 * Display rule only, the server decides: a step can be decided when it is pending, assigned to
 * the user and not requested by the same person (no self-approval, separation of duties).
 */
export function canDecide(item: ApprovalItem, userId: string): boolean {
  return item.state === "PENDING" && item.canDecide && item.blockedBy === null && item.requestedById !== userId;
}

/** The reason shown when the decision buttons are hidden. */
export function blockReason(item: ApprovalItem, userId: string): ApprovalItem["blockedBy"] {
  if (item.requestedById === userId) return "SELF_APPROVAL";
  if (item.state !== "PENDING") return "ALREADY_DECIDED";
  return item.blockedBy ?? (item.canDecide ? null : "NOT_ASSIGNED");
}

/** Rejecting or returning needs a reason the requester can act on; approving does not. */
export function validateDecision(decision: Decision, comment: string): FieldError[] {
  const c = comment.trim();
  if (c.length > COMMENT_MAX) return [{ field: "comment", code: "max_length", message: "max_length" }];
  if (decision !== "APPROVE" && c.length < COMMENT_MIN) return [{ field: "comment", code: "required", message: "required" }];
  return [];
}

export function isOverdue(item: ApprovalItem, now: Date = new Date()): boolean {
  return item.state === "PENDING" && !!item.dueAt && new Date(item.dueAt).getTime() < now.getTime();
}

/** Overdue first, then the closest due date, then the oldest request. */
export function sortInbox(items: readonly ApprovalItem[], now: Date = new Date()): ApprovalItem[] {
  const due = (i: ApprovalItem) => (i.dueAt ? new Date(i.dueAt).getTime() : Number.POSITIVE_INFINITY);
  return [...items].sort((a, b) => {
    const o = Number(isOverdue(b, now)) - Number(isOverdue(a, now));
    if (o) return o;
    const d = due(a) - due(b);
    if (d) return d;
    return new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime();
  });
}

/** Counts per kind of the pending items (for the filter chips). */
export function countByKind(items: readonly ApprovalItem[]): Partial<Record<ApprovalKind, number>> {
  const out: Partial<Record<ApprovalKind, number>> = {};
  for (const i of items) if (i.state === "PENDING") out[i.kind] = (out[i.kind] ?? 0) + 1;
  return out;
}
