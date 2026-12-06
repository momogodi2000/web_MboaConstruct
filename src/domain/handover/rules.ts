import { type FieldError } from "../shared/errors";
import { type Defect, type DefectInput, type Warranty } from "./types";

const DAY_MS = 86_400_000;
export const DEFECT_SEVERITIES = ["MINOR", "MAJOR", "CRITICAL"] as const;

/** Whole days left in the warranty on `today` (0 on the last day; negative once it has ended). */
export function warrantyDaysLeft(w: Warranty, today: string): number {
  return Math.round((Date.parse(`${w.warrantyEndsAt}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}
export const isUnderWarranty = (w: Warranty, today: string) => w.handoverDate <= today && warrantyDaysLeft(w, today) >= 0;

export function validateDefect(d: DefectInput, warranties: readonly Warranty[], today: string): FieldError[] {
  const e: FieldError[] = [];
  const w = warranties.find((x) => x.projectId === d.projectId);
  if (!d.projectId) e.push({ field: "project", code: "required", message: "required" });
  else if (!w || !isUnderWarranty(w, today)) e.push({ field: "project", code: "not_under_warranty", message: "not_under_warranty" });
  if (d.title.trim().length < 5) e.push({ field: "title", code: "required", message: "required" });
  else if (d.title.trim().length > 200) e.push({ field: "title", code: "too_long", message: "too_long" });
  if (d.description.trim().length < 10) e.push({ field: "description", code: "required", message: "required" });
  else if (d.description.trim().length > 5000) e.push({ field: "description", code: "too_long", message: "too_long" });
  if (!d.location.trim()) e.push({ field: "location", code: "required", message: "required" });
  return e;
}

export const isOpenDefect = (d: Defect) => d.status !== "RESOLVED" && d.status !== "REJECTED" && d.status !== "CLOSED";
export const isResponseLate = (d: Defect, now: Date = new Date()) => d.status === "REPORTED" && !!d.responseDueAt && Date.parse(d.responseDueAt) < now.getTime();
