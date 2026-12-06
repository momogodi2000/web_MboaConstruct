import { type FieldError } from "../shared/errors";
import { type ApprovalStep, type ApprovalWorkflow, type DailyReport, type DailyReportDraft, type IncidentDraft, type NcDraft, type NonConformity, type ProjectTask, type TaskDraft, type TaskStatus } from "./types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const req = (field: string): FieldError => ({ field, code: "REQUIRED", message: "required" });

/** Status moves offered on the web (the server keeps the last word). Cancelled and done are final here. */
export function nextTaskStatuses(t: ProjectTask): TaskStatus[] {
  switch (t.status) {
    case "todo":
      return ["in_progress"];
    case "in_progress":
      return ["review", "done"];
    case "review":
      return ["in_progress", "done"];
    default:
      return [];
  }
}

export function validateTask(d: TaskDraft): FieldError[] {
  const errors: FieldError[] = [];
  if (!d.name.trim()) errors.push(req("name"));
  else if (d.name.trim().length > 255) errors.push({ field: "name", code: "TOO_LONG", message: "too_long" });
  if (d.plannedStart && !DATE.test(d.plannedStart)) errors.push({ field: "planned_start", code: "INVALID", message: "invalid_date" });
  if (d.plannedEnd && !DATE.test(d.plannedEnd)) errors.push({ field: "planned_end", code: "INVALID", message: "invalid_date" });
  if (!errors.length && d.plannedStart && d.plannedEnd && d.plannedEnd < d.plannedStart)
    errors.push({ field: "planned_end", code: "INVALID", message: "end_before_start" });
  return errors;
}

export const reportActions = (r: DailyReport) => ({
  submit: r.status === "DRAFT" || r.status === "REJECTED",
  review: r.status === "SUBMITTED",
});

export function validateDailyReport(d: DailyReportDraft, today: string): FieldError[] {
  const errors: FieldError[] = [];
  if (!DATE.test(d.date)) errors.push(req("report_date"));
  else if (d.date > today) errors.push({ field: "report_date", code: "INVALID", message: "future_date" });
  if (!d.worksSummary.trim()) errors.push(req("works_summary"));
  return errors;
}

export function validateIncident(d: IncidentDraft, today: string): FieldError[] {
  const errors: FieldError[] = [];
  if (!DATE.test(d.date)) errors.push(req("incident_date"));
  else if (d.date > today) errors.push({ field: "incident_date", code: "INVALID", message: "future_date" });
  if (!d.description.trim()) errors.push(req("description"));
  return errors;
}

export function validateNc(d: NcDraft): FieldError[] {
  const errors: FieldError[] = [];
  if (!d.title.trim()) errors.push(req("title"));
  if (!d.description.trim()) errors.push(req("description"));
  return errors;
}

/** The backend refuses to resolve a non-conformity while a corrective action is still open. */
export const canResolveNc = (nc: NonConformity): boolean =>
  (nc.status === "open" || nc.status === "in_progress") && nc.actions.every((a) => a.status === "COMPLETED" || a.status === "VERIFIED");

export const isOpenNc = (nc: NonConformity): boolean => nc.status === "open" || nc.status === "in_progress";

/** A pending step of an active circuit can be decided by its own approver only (backend rule). */
export const canReview = (w: ApprovalWorkflow, s: ApprovalStep, userId: string): boolean => w.status === "ACTIVE" && s.status === "PENDING" && s.approverId === userId;

export function validateCircuit(approverIds: readonly string[]): FieldError[] {
  const ids = approverIds.filter(Boolean);
  if (!ids.length) return [req("steps")];
  if (new Set(ids).size !== ids.length) return [{ field: "steps", code: "INVALID", message: "duplicate_approver" }];
  return [];
}

/** Percentage of the budget already consumed (actual / total), null when there is no budget. */
export function consumedPercent(total: string, actual: string): number | null {
  const t = Number(total);
  const a = Number(actual);
  if (!Number.isFinite(t) || !Number.isFinite(a) || t <= 0) return null;
  return Math.round((a / t) * 1000) / 10;
}

/** Budget alert thresholds of M3-17 (80, 90, 100 %). */
export function budgetAlert(percent: number | null): "none" | "80" | "90" | "100" {
  if (percent === null) return "none";
  if (percent >= 100) return "100";
  if (percent >= 90) return "90";
  if (percent >= 80) return "80";
  return "none";
}
