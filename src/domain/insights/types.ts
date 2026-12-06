import { type Money } from "../shared/money";

/** Advanced web capabilities (Phase F): executive reporting, AI insights, light BIM, HR, compliance. */

export type Health = "on_track" | "late" | "over_budget" | "critical";

export interface PortfolioProject {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly status: string;
  readonly completionPercent: number;
  readonly budget: Money;
  readonly actual: Money;
  readonly variancePercent: number | null;
  readonly cpi: number | null;
  readonly spi: number | null;
  readonly delayedTasks: number;
  readonly health: Health;
}

export interface PortfolioKpis {
  readonly totalProjects: number;
  readonly activeProjects: number;
  readonly onTrack: number;
  readonly late: number;
  readonly overBudget: number;
  readonly totalBudget: Money;
  readonly totalActual: Money;
  readonly utilizationPercent: number | null;
  readonly projects: readonly PortfolioProject[];
}

export interface ProjectDashboard {
  readonly completionPercent: number;
  readonly tasks: { readonly total: number; readonly done: number; readonly inProgress: number; readonly todo: number; readonly overdue: number };
  readonly openNc: number;
  readonly openIncidents: number;
  readonly delayEvents: number;
  readonly daysLost: number;
  readonly totalRisks: number;
  readonly health: { readonly status: string; readonly score: number | null } | null;
}

/** One S-curve date: planned (PV), earned (EV) and actual cost (AC); future points have no EV/AC. */
export interface SCurvePoint {
  readonly date: string;
  readonly planned: number;
  readonly earned: number | null;
  readonly actual: number | null;
}

export interface SCurve {
  readonly currency: string;
  readonly points: readonly SCurvePoint[];
}

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface BudgetAnomaly {
  readonly id: string;
  readonly type: string;
  readonly description: string;
  readonly amount: Money | null;
  readonly severity: Severity;
  readonly isResolved: boolean;
  readonly detectedAt: string;
}

export interface DelayRisk {
  readonly id: string;
  readonly analysisDate: string | null;
  readonly score: number;
  readonly delayDays: number;
}

export interface BimFile {
  readonly id: string;
  readonly filename: string;
  readonly format: string;
  readonly status: string;
  readonly isCurrent: boolean;
  readonly projectId: string;
}

export type Vec3 = readonly [number, number, number];

export interface BimElement {
  readonly id: string;
  readonly guid: string;
  readonly type: string;
  readonly name: string;
  readonly storey: string;
  readonly box: { readonly min: Vec3; readonly max: Vec3 } | null;
}

export interface Certification {
  readonly id: string;
  readonly workerId: string;
  readonly name: string;
  readonly issuedBy: string;
  readonly expiry: string | null;
  readonly isValid: boolean;
}

export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface LeaveRequest {
  readonly id: string;
  readonly workerId: string;
  readonly type: string;
  readonly start: string;
  readonly end: string;
  readonly reason: string;
  readonly status: LeaveStatus;
}

export interface Guarantee {
  readonly id: string;
  readonly type: string;
  readonly bank: string;
  readonly reference: string;
  readonly amount: Money;
  readonly expiry: string | null;
  readonly status: string;
  readonly projectId: string;
}

export const ITEM_STATUSES = ["PENDING", "COMPLIANT", "NON_COMPLIANT", "NA"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export interface ChecklistItem {
  readonly id: string;
  readonly description: string;
  readonly mandatory: boolean;
  readonly status: ItemStatus;
}

export interface ComplianceChecklist {
  readonly id: string;
  readonly title: string;
  readonly phase: string;
  readonly status: string;
  readonly projectId: string | null;
  readonly items: readonly ChecklistItem[];
}
