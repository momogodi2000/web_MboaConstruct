import { type FieldError } from "../shared/errors";
import {
  type DepartmentCode,
  type EscalationType,
  type FeedbackStatus,
  type Incident,
  type NewTicket,
  type Priority,
  type PublicRequest,
  type Satisfaction,
  type Ticket,
  type TicketStatus,
} from "./types";

export const TICKET_STATUSES: readonly TicketStatus[] = [
  "NEW",
  "OPEN",
  "ASSIGNED",
  "IN_PROGRESS",
  "AWAITING_CUSTOMER",
  "AWAITING_INTERNAL",
  "ESCALATED",
  "SCHEDULED",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
  "CANCELLED",
  "DUPLICATE",
];
export const PRIORITIES: readonly Priority[] = ["P1", "P2", "P3", "P4"];
export const DEPARTMENTS: readonly DepartmentCode[] = ["GENERAL", "TECHNICAL", "BILLING", "LICENSING", "FUNCTIONAL", "SECURITY", "SUCCESS", "FEEDBACK", "ENTERPRISE", "SALES"];
export const ESCALATIONS: readonly EscalationType[] = ["AGENT", "DEPARTMENT", "ENGINEERING", "BILLING", "SECURITY", "MANAGEMENT", "SLA_BREACH", "CRITICAL_INCIDENT"];
export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "NEEDS_CLARIFICATION",
  "ACCEPTED",
  "PLANNED",
  "IN_DEVELOPMENT",
  "RELEASED",
  "DECLINED",
  "DUPLICATE",
  "ARCHIVED",
];

const FINAL: ReadonlySet<TicketStatus> = new Set(["CLOSED", "CANCELLED", "DUPLICATE"]);

export const isFinal = (s: TicketStatus): boolean => FINAL.has(s);
export const isResolved = (s: TicketStatus): boolean => s === "RESOLVED" || s === "CLOSED";

/** Staff transitions, mirroring the planned state machine; the API stays the authority. */
const STAFF_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  NEW: ["OPEN", "ASSIGNED", "CANCELLED", "DUPLICATE"],
  OPEN: ["ASSIGNED", "IN_PROGRESS", "AWAITING_CUSTOMER", "ESCALATED", "CANCELLED", "DUPLICATE"],
  ASSIGNED: ["IN_PROGRESS", "AWAITING_CUSTOMER", "AWAITING_INTERNAL", "ESCALATED", "SCHEDULED", "RESOLVED"],
  IN_PROGRESS: ["AWAITING_CUSTOMER", "AWAITING_INTERNAL", "ESCALATED", "SCHEDULED", "RESOLVED"],
  AWAITING_CUSTOMER: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
  AWAITING_INTERNAL: ["IN_PROGRESS", "ESCALATED", "RESOLVED"],
  ESCALATED: ["IN_PROGRESS", "AWAITING_INTERNAL", "RESOLVED"],
  SCHEDULED: ["IN_PROGRESS", "RESOLVED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["ASSIGNED", "IN_PROGRESS", "AWAITING_CUSTOMER", "ESCALATED", "RESOLVED"],
  CANCELLED: [],
  DUPLICATE: [],
};

export const staffTransitions = (s: TicketStatus): readonly TicketStatus[] => STAFF_TRANSITIONS[s];

/** Customers can reopen a resolved or closed request, and cancel one nobody works on yet. */
export const canCustomerReopen = (t: Ticket): boolean => isResolved(t.status);
export const canCustomerCancel = (t: Ticket): boolean => t.status === "NEW" || t.status === "OPEN";
export const canCustomerReply = (t: Ticket): boolean => !isFinal(t.status);
export const canRate = (t: Ticket): boolean => isResolved(t.status) && !t.satisfactionRated;

/** Topics that are never gated by plan (support_services.md §6). */
export const ALWAYS_AVAILABLE: readonly DepartmentCode[] = ["SECURITY", "BILLING", "LICENSING"];

const REFERENCE = /^CEP-SUP-\d{4}-\d{6}$/;
export const isTicketReference = (v: string): boolean => REFERENCE.test(v.trim().toUpperCase());

export const priorityTone = (p: Priority): "danger" | "warning" | "info" | "neutral" => (p === "P1" ? "danger" : p === "P2" ? "warning" : p === "P3" ? "info" : "neutral");

export function statusTone(s: TicketStatus): "success" | "warning" | "danger" | "info" | "neutral" {
  if (s === "RESOLVED" || s === "CLOSED") return "success";
  if (s === "AWAITING_CUSTOMER") return "warning";
  if (s === "ESCALATED") return "danger";
  if (s === "CANCELLED" || s === "DUPLICATE") return "neutral";
  return "info";
}

/** SLA countdown for one deadline; `breached` once the deadline has passed without the event. */
export function slaState(due: string | null, doneAt: string | null, now: Date = new Date()): { state: "none" | "met" | "running" | "breached"; minutes: number } {
  if (!due) return { state: "none", minutes: 0 };
  const dueMs = Date.parse(due);
  if (doneAt) return { state: Date.parse(doneAt) <= dueMs ? "met" : "breached", minutes: 0 };
  const left = Math.round((dueMs - now.getTime()) / 60_000);
  return left >= 0 ? { state: "running", minutes: left } : { state: "breached", minutes: -left };
}

/**
 * Support never asks for passwords, one-time codes, TOTP secrets, Mobile Money PINs or card
 * security codes. A message that looks like one is held back until the user removes it.
 */
const SECRET_PATTERNS: readonly RegExp[] = [
  /\b(?:mot\s+de\s+passe|password|passwd|mdp)\s*[:=]/i,
  /\b(?:code\s+pin|pin|cvv|cvc|code\s+de\s+s[ée]curit[ée])\s*[:=]?\s*\d{3,6}\b/i,
  /\b(?:otp|totp|code\s+(?:de\s+)?v[ée]rification|verification\s+code)\s*[:=]?\s*\d{6}\b/i,
  /\b(?:\d[ -]?){13,19}\b/,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{8,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./,
];

export const looksLikeSecret = (text: string): boolean => SECRET_PATTERNS.some((p) => p.test(text));

const req = (field: string): FieldError => ({ field, code: "REQUIRED", message: "required" });
const tooLong = (field: string): FieldError => ({ field, code: "TOO_LONG", message: "too_long" });
const secret = (field: string): FieldError => ({ field, code: "SECRET_DETECTED", message: "secret_detected" });

export function validateTicket(t: NewTicket): FieldError[] {
  const errors: FieldError[] = [];
  if (!t.subject.trim()) errors.push(req("subject"));
  else if (t.subject.trim().length > 200) errors.push(tooLong("subject"));
  if (!t.description.trim()) errors.push(req("description"));
  else if (t.description.length > 10_000) errors.push(tooLong("description"));
  if (!DEPARTMENTS.includes(t.department)) errors.push(req("department"));
  if (!PRIORITIES.includes(t.urgency)) errors.push(req("urgency"));
  for (const f of ["subject", "description", "expected", "actual", "steps"] as const) {
    const v = t[f];
    if (v && looksLikeSecret(v)) errors.push(secret(f));
  }
  return errors;
}

export function validateMessage(body: string, field = "body"): FieldError[] {
  if (!body.trim()) return [req(field)];
  if (body.length > 10_000) return [tooLong(field)];
  if (looksLikeSecret(body)) return [secret(field)];
  return [];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validatePublicRequest(r: PublicRequest): FieldError[] {
  const errors: FieldError[] = [];
  if (!r.name.trim()) errors.push(req("name"));
  if (!EMAIL.test(r.email.trim())) errors.push({ field: "email", code: "INVALID", message: "invalid_email" });
  if (!r.message.trim()) errors.push(req("message"));
  else if (r.message.length > 5_000) errors.push(tooLong("message"));
  else if (looksLikeSecret(r.message)) errors.push(secret("message"));
  if ((r.kind === "SALES" || r.kind === "DEMO") && !r.company.trim()) errors.push(req("company"));
  if (r.kind === "DEMO" && r.preferredDate && !/^\d{4}-\d{2}-\d{2}$/.test(r.preferredDate)) errors.push({ field: "preferredDate", code: "INVALID", message: "invalid_date" });
  if (!r.consent) errors.push(req("consent"));
  return errors;
}

/** Bots fill hidden fields; such submissions are dropped silently on the client. */
export const isSpam = (r: PublicRequest): boolean => r.website.trim() !== "";

export function validateSatisfaction(s: Partial<Satisfaction>): FieldError[] {
  const errors: FieldError[] = [];
  if (!s.rating || s.rating < 1 || s.rating > 5) errors.push(req("rating"));
  if (s.effort != null && (s.effort < 1 || s.effort > 5)) errors.push({ field: "effort", code: "INVALID", message: "invalid_choice" });
  if (s.comment && s.comment.length > 2_000) errors.push(tooLong("comment"));
  return errors;
}

/** Org admins see only requests their employees chose to share, never private ones. */
export const visibleToOrgAdmin = (t: Ticket, orgId: string): boolean => t.organizationId === orgId && t.sharedWithOrganization;

/** Public status page: ongoing incidents, announced maintenance and the recent history. */
export function splitIncidents(list: readonly Incident[], now: Date = new Date(), historyDays = 30): { active: Incident[]; scheduled: Incident[]; history: Incident[] } {
  const since = now.getTime() - historyDays * 86_400_000;
  const byStart = (a: Incident, b: Incident) => Date.parse(b.startedAt) - Date.parse(a.startedAt);
  return {
    active: list.filter((i) => i.status !== "RESOLVED" && i.status !== "SCHEDULED").sort(byStart),
    scheduled: list.filter((i) => i.status === "SCHEDULED" && (!i.scheduledFor || Date.parse(i.scheduledFor) >= now.getTime())).sort((a, b) => Date.parse(a.scheduledFor ?? a.startedAt) - Date.parse(b.scheduledFor ?? b.startedAt)),
    history: list.filter((i) => i.status === "RESOLVED" && Date.parse(i.resolvedAt ?? i.startedAt) >= since).sort(byStart),
  };
}
