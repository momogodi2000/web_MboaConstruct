import { type FieldError } from "../shared/errors";
import { type BimElement, type ComplianceChecklist, ITEM_STATUSES, type ItemStatus, type LeaveRequest, type SCurvePoint, type Vec3 } from "./types";

const DAY = 86_400_000;

/** Expiry follow-up (M12-05 qualifications, M13-05 guarantees): expired, due within `warnDays`, valid. */
export function expiryState(expiry: string | null, today: string, warnDays = 30): "none" | "expired" | "soon" | "valid" {
  if (!expiry) return "none";
  if (expiry < today) return "expired";
  const days = Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
  return days <= warnDays ? "soon" : "valid";
}

/** Mandatory checklist items already decided (compliant or not applicable) and those blocking. */
export function checklistProgress(c: ComplianceChecklist): { done: number; total: number; blocking: number } {
  const mandatory = c.items.filter((i) => i.mandatory);
  return {
    done: mandatory.filter((i) => i.status === "COMPLIANT" || i.status === "NA").length,
    total: mandatory.length,
    blocking: mandatory.filter((i) => i.status === "NON_COMPLIANT").length,
  };
}

export const isItemStatus = (s: string): s is ItemStatus => (ITEM_STATUSES as readonly string[]).includes(s);

/** Schedule (SPI = EV/PV) and cost (CPI = EV/AC) performance at the last measured point. */
export function curveIndices(points: readonly SCurvePoint[]): { spi: number | null; cpi: number | null } {
  const last = [...points].reverse().find((p) => p.earned !== null);
  if (!last || last.earned === null) return { spi: null, cpi: null };
  const ratio = (a: number, b: number | null) => (b !== null && b > 0 ? Math.round((a / b) * 100) / 100 : null);
  return { spi: ratio(last.earned, last.planned), cpi: ratio(last.earned, last.actual) };
}

/** Chart geometry for the S-curve: x by date, y by value, in a `width` x `height` box. */
export function curveGeometry(points: readonly SCurvePoint[], width: number, height: number) {
  const times = points.map((p) => Date.parse(`${p.date}T00:00:00Z`));
  const t0 = Math.min(...times);
  const span = Math.max(...times) - t0 || 1;
  const max = Math.max(1, ...points.flatMap((p) => [p.planned, p.earned ?? 0, p.actual ?? 0]));
  const x = (i: number) => Math.round(((times[i]! - t0) / span) * width * 10) / 10;
  const y = (v: number) => Math.round((height - (v / max) * height) * 10) / 10;
  const line = (pick: (p: SCurvePoint) => number | null) =>
    points
      .map((p, i) => ({ v: pick(p), i }))
      .filter((p): p is { v: number; i: number } => p.v !== null)
      .map((p) => `${x(p.i)},${y(p.v)}`)
      .join(" ");
  return { max, planned: line((p) => p.planned), earned: line((p) => p.earned), actual: line((p) => p.actual) };
}

/** Storeys present in the model, in first-seen order. */
export function storeys(elements: readonly BimElement[]): string[] {
  const out: string[] = [];
  for (const e of elements) if (e.storey && !out.includes(e.storey)) out.push(e.storey);
  return out;
}

/** Axis-aligned bounds of every element with geometry, with centre and largest extent (camera framing). */
export function sceneBounds(elements: readonly BimElement[]): { min: Vec3; max: Vec3; center: Vec3; size: number } | null {
  const boxes = elements.flatMap((e) => (e.box ? [e.box] : []));
  if (!boxes.length) return null;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const b of boxes)
    for (let i = 0; i < 3; i += 1) {
      min[i] = Math.min(min[i]!, b.min[i]!);
      max[i] = Math.max(max[i]!, b.max[i]!);
    }
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  return { min, max, center, size: Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1) };
}

/** Only pending leave can be decided; a rejection states its reason. */
export const canDecideLeave = (l: LeaveRequest) => l.status === "PENDING";

export function validateRejection(reason: string): FieldError[] {
  return reason.trim() ? [] : [{ field: "reason", code: "REQUIRED", message: "required" }];
}
