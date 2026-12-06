import { type OperationsRepository } from "@/domain/operations/ports";
import { validateCircuit, validateDailyReport, validateIncident, validateNc, validateTask } from "@/domain/operations/rules";
import {
  type ApprovalStep,
  type DailyReport,
  type DailyReportDraft,
  type Expense,
  type IncidentDraft,
  type NcDraft,
  type NonConformity,
  type ProjectTask,
  type TaskDraft,
  type TaskStatus,
} from "@/domain/operations/types";
import { invalid } from "@/domain/shared/errors";
import { MAX_PAGE_SIZE } from "@/domain/shared/page";

const PAGE = 25;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Internal operational workflows; `today` is injected so the rules stay deterministic. */
export function operationsUseCases(repo: OperationsRepository, today: () => string = () => new Date().toISOString().slice(0, 10)) {
  return {
    members: (projectId: string) => repo.members(projectId),
    tasks: (projectId: string, page: number, status = "", search = "", pageSize = PAGE) =>
      repo.tasks(projectId, { page, pageSize: Math.min(Math.max(1, pageSize), MAX_PAGE_SIZE), status: status || undefined, search: search.trim() || undefined }),
    async createTask(projectId: string, draft: TaskDraft) {
      const d = { ...draft, name: draft.name.trim() };
      const errors = validateTask(d);
      if (errors.length) invalid(errors);
      return repo.createTask(projectId, d);
    },
    setTaskStatus: (task: ProjectTask, status: TaskStatus) => repo.setTaskStatus(task, status),
    reports: (projectId: string, page: number) => repo.reports(projectId, { page, pageSize: PAGE }),
    async createReport(projectId: string, draft: DailyReportDraft) {
      const d = { ...draft, worksSummary: draft.worksSummary.trim(), problems: draft.problems.trim() };
      const errors = validateDailyReport(d, today());
      if (errors.length) invalid(errors);
      return repo.createReport(projectId, d);
    },
    submitReport: (projectId: string, r: DailyReport) => repo.reportAction(projectId, r, "submit"),
    approveReport: (projectId: string, r: DailyReport) => repo.reportAction(projectId, r, "approve"),
    async rejectReport(projectId: string, r: DailyReport, reason: string) {
      if (!reason.trim()) invalid([{ field: "reason", code: "REQUIRED", message: "required" }]);
      return repo.reportAction(projectId, r, "reject", reason.trim());
    },
    incidents: (projectId: string, page: number) => repo.incidents(projectId, { page, pageSize: PAGE }),
    async declareIncident(projectId: string, draft: IncidentDraft) {
      const d = { ...draft, description: draft.description.trim(), immediateActions: draft.immediateActions.trim() };
      const errors = validateIncident(d, today());
      if (errors.length) invalid(errors);
      return repo.declareIncident(projectId, d);
    },
    nonConformities: (projectId: string, page: number) => repo.nonConformities(projectId, { page, pageSize: PAGE }),
    async declareNc(projectId: string, draft: NcDraft) {
      const d = { ...draft, title: draft.title.trim(), description: draft.description.trim(), location: draft.location.trim() };
      const errors = validateNc(d);
      if (errors.length) invalid(errors);
      return repo.declareNc(projectId, d);
    },
    async addCorrectiveAction(projectId: string, nc: NonConformity, description: string, dueDate: string) {
      const errors = [];
      if (!description.trim()) errors.push({ field: "description", code: "REQUIRED", message: "required" });
      if (dueDate && !DATE.test(dueDate)) errors.push({ field: "due_date", code: "INVALID", message: "invalid_date" });
      if (errors.length) invalid(errors);
      return repo.addCorrectiveAction(projectId, nc, description.trim(), dueDate);
    },
    resolveNc: (projectId: string, nc: NonConformity) => repo.resolveNc(projectId, nc),
    financeOverview: (projectId: string, withRetention: boolean) => repo.financeOverview(projectId, withRetention),
    expenses: (projectId: string, page: number, status = "") => repo.expenses(projectId, { page, pageSize: PAGE, status: status || undefined }),
    approveExpense: (e: Expense) => repo.approveExpense(e),
    async startCircuit(documentId: string, approverIds: readonly string[]) {
      const ids = approverIds.filter(Boolean);
      const errors = validateCircuit(ids);
      if (!documentId) errors.unshift({ field: "document", code: "REQUIRED", message: "required" });
      if (errors.length) invalid(errors);
      return repo.startCircuit(documentId, ids);
    },
    async reviewStep(step: ApprovalStep, decision: "approved" | "rejected", comments: string) {
      if (decision === "rejected" && !comments.trim()) invalid([{ field: "comments", code: "REQUIRED", message: "required" }]);
      return repo.reviewStep(step, decision, comments.trim());
    },
  };
}

export type OperationsUseCases = ReturnType<typeof operationsUseCases>;
