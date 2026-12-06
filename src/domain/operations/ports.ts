import { type Page, type PageQuery } from "../shared/page";
import {
  type ApprovalStep,
  type ApprovalWorkflow,
  type DailyReport,
  type DailyReportDraft,
  type Expense,
  type IncidentDraft,
  type NcDraft,
  type NonConformity,
  type ProjectFinanceOverview,
  type ProjectMember,
  type ProjectTask,
  type SiteIncident,
  type TaskDraft,
  type TaskStatus,
} from "./types";

export interface OperationsRepository {
  members(projectId: string): Promise<readonly ProjectMember[]>;
  tasks(projectId: string, query: PageQuery & { status?: string }): Promise<Page<ProjectTask>>;
  createTask(projectId: string, draft: TaskDraft): Promise<void>;
  setTaskStatus(task: ProjectTask, status: TaskStatus): Promise<void>;
  reports(projectId: string, query: PageQuery): Promise<Page<DailyReport>>;
  createReport(projectId: string, draft: DailyReportDraft): Promise<DailyReport>;
  reportAction(projectId: string, report: DailyReport, action: "submit" | "approve" | "reject", reason?: string): Promise<DailyReport>;
  incidents(projectId: string, query: PageQuery): Promise<Page<SiteIncident>>;
  declareIncident(projectId: string, draft: IncidentDraft): Promise<SiteIncident>;
  nonConformities(projectId: string, query: PageQuery): Promise<Page<NonConformity>>;
  declareNc(projectId: string, draft: NcDraft): Promise<NonConformity>;
  addCorrectiveAction(projectId: string, nc: NonConformity, description: string, dueDate: string): Promise<void>;
  resolveNc(projectId: string, nc: NonConformity): Promise<NonConformity>;
  financeOverview(projectId: string, withRetention: boolean): Promise<ProjectFinanceOverview>;
  expenses(projectId: string, query: PageQuery & { status?: string }): Promise<Page<Expense>>;
  approveExpense(expense: Expense): Promise<Expense>;
  startCircuit(documentId: string, approverIds: readonly string[]): Promise<ApprovalWorkflow>;
  /** POST with If-Match: a stale step version is a conflict, never last-write-wins. */
  reviewStep(step: ApprovalStep, decision: "approved" | "rejected", comments: string): Promise<ApprovalStep>;
}
