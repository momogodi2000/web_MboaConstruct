import { type FieldError } from "../shared/errors";
import { type ExportDataset, type ExportFormat, type ExportJob, type ScheduledReportInput } from "./types";

export const DATASETS: readonly ExportDataset[] = ["portfolio_summary", "project_expenses", "project_invoices", "project_tasks", "project_health"];
export const FORMATS: readonly ExportFormat[] = ["xlsx", "csv", "pdf"];
export const NAME_MAX = 200;
export const RECIPIENTS_MAX = 20;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Splits a recipient list typed with commas, semicolons or line breaks; keeps unique addresses. */
export function parseRecipients(raw: string): string[] {
  return [...new Set(raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
}

export function validateSchedule(input: ScheduledReportInput): FieldError[] {
  const errors: FieldError[] = [];
  const name = input.name.trim();
  if (!name) errors.push({ field: "name", code: "required", message: "required" });
  else if (name.length > NAME_MAX) errors.push({ field: "name", code: "max_length", message: "max_length" });
  if (!input.recipients.length) errors.push({ field: "recipient_emails", code: "required", message: "required" });
  else if (input.recipients.length > RECIPIENTS_MAX) errors.push({ field: "recipient_emails", code: "too_many", message: "too_many" });
  else if (input.recipients.some((r) => !EMAIL.test(r))) errors.push({ field: "recipient_emails", code: "invalid", message: "invalid" });
  return errors;
}

export const isFinished = (job: ExportJob) => job.status === "COMPLETED" || job.status === "FAILED";

/** Poll interval while a job runs: quick at first, then every 5 s; none once finished. */
export function pollDelay(job: ExportJob, attempt: number): number | false {
  if (isFinished(job)) return false;
  return attempt < 5 ? 1000 : 5000;
}

/** File name of a finished export (the download endpoint is binary without a name in the contract). */
export function exportFileName(job: ExportJob): string {
  const ext = job.format ?? (job.reportType === "csv" ? "csv" : job.reportType === "pdf" ? "pdf" : "xlsx");
  return `constructease-${job.reportType}-${job.createdAt.slice(0, 10)}.${ext}`;
}

/** "1,2 Mo" style size for the user's locale. */
export function humanSize(bytes: number | null, locale: string): string {
  if (bytes == null) return "—";
  const fr = locale.startsWith("fr");
  const units = fr ? ["o", "Ko", "Mo", "Go"] : ["B", "KB", "MB", "GB"];
  let n = bytes;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u += 1;
  }
  return `${new Intl.NumberFormat(fr ? "fr-FR" : "en-GB", { maximumFractionDigits: u ? 1 : 0 }).format(n)} ${units[u]}`;
}
