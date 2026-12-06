import { type Money } from "../shared/money";
import { type Versioned } from "../shared/versioned";

/** Internal operational workflows (Phase E): tasks, site diary, quality, finance follow-up, document circuits. */

export type TaskStatus = "todo" | "in_progress" | "review" | "done" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "critical";

export interface ProjectTask {
  readonly id: string;
  readonly projectId: string;
  readonly name: string;
  readonly description: string;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly plannedStart: string | null;
  readonly plannedEnd: string | null;
  readonly completionPercent: number;
  readonly assigneeId: string | null;
  readonly assigneeName: string;
  readonly updatedAt: string;
}

export interface TaskDraft {
  readonly name: string;
  readonly priority: TaskPriority;
  readonly plannedStart: string;
  readonly plannedEnd: string;
  readonly assigneeId: string;
}

export type ReportStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
export type Weather = "CLEAR" | "CLOUDY" | "RAINY" | "STORMY" | "HARMATTAN";

export interface DailyReport {
  readonly id: string;
  readonly number: string;
  readonly date: string;
  readonly status: ReportStatus;
  readonly weather: Weather | null;
}

export interface DailyReportDraft {
  readonly date: string;
  readonly weather: Weather;
  readonly worksSummary: string;
  readonly problems: string;
}

export type IncidentType = "accident" | "near_miss" | "property_damage" | "environmental" | "security" | "other";
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SiteIncident {
  readonly id: string;
  readonly date: string;
  readonly type: IncidentType;
  readonly severity: Severity;
  readonly description: string;
  readonly immediateActions: string;
  readonly isResolved: boolean;
}

export interface IncidentDraft {
  readonly date: string;
  readonly type: IncidentType;
  readonly severity: Severity;
  readonly description: string;
  readonly immediateActions: string;
}

export type NcSeverity = "MINOR" | "MAJOR" | "CRITICAL";
export type NcStatus = "open" | "in_progress" | "resolved" | "closed" | "rejected";

export interface CorrectiveAction {
  readonly id: string;
  readonly description: string;
  readonly status: string;
  readonly dueDate: string | null;
}

export interface NonConformity {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly description: string;
  readonly severity: NcSeverity;
  readonly status: NcStatus;
  readonly location: string;
  readonly deadline: string | null;
  readonly actions: readonly CorrectiveAction[];
}

export interface NcDraft {
  readonly title: string;
  readonly description: string;
  readonly severity: NcSeverity;
  readonly location: string;
}

/** Budget follow-up figures (prévu, engagé, réalisé, reste) and invoicing position of one project. */
export interface ProjectFinanceOverview {
  readonly budget: { readonly total: Money; readonly committed: Money; readonly actual: Money; readonly remaining: Money };
  readonly invoicing: { readonly invoiced: Money; readonly paid: Money; readonly outstanding: Money };
  readonly retention: { readonly withheld: Money; readonly released: Money; readonly outstanding: Money } | null;
}

export type ExpenseStatus = "pending" | "approved" | "rejected";

export interface Expense {
  readonly id: string;
  readonly description: string;
  readonly amount: Money;
  readonly category: string;
  readonly date: string;
  readonly payee: string;
  readonly status: ExpenseStatus;
}

export type StepStatus = "PENDING" | "APPROVED" | "REJECTED" | "SKIPPED";

export interface ApprovalStep extends Versioned {
  readonly id: string;
  readonly number: number;
  readonly approverId: string;
  readonly approverEmail: string;
  readonly status: StepStatus;
  readonly comments: string;
  readonly reviewedAt: string | null;
}

export interface ApprovalWorkflow extends Versioned {
  readonly id: string;
  readonly title: string;
  readonly status: "ACTIVE" | "COMPLETED" | "CANCELLED";
  readonly steps: readonly ApprovalStep[];
}

export interface ProjectMember {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly role: string;
}
