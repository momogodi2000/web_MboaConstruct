import { type OperationsRepository } from "@/domain/operations/ports";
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
} from "@/domain/operations/types";
import { type PageQuery } from "@/domain/shared/page";
import { ifMatch } from "@/domain/shared/versioned";
import { type ApiClient, call } from "../api/client";
import { type components } from "../api/schema.generated";
import { num, obj, str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];

const XAF = (v: unknown) => ({ amount: str(v, "0"), currency: "XAF" });

export const toTask = (t: S["Task"]): ProjectTask => ({
  id: t.id,
  projectId: t.project,
  name: t.name,
  description: str(t.description),
  status: t.status ?? "todo",
  priority: t.priority ?? "medium",
  plannedStart: strOrNull(t.planned_start),
  plannedEnd: strOrNull(t.planned_end),
  completionPercent: num(t.completion_percent),
  assigneeId: strOrNull(t.assigned_to),
  assigneeName: str(t.assigned_to_name),
  updatedAt: t.updated_at,
});

/** The create response (DailyReportCreate) has no id or status in the contract: read defensively. */
export const toReport = (r: S["DailyReportList"] | S["DailyReport"]): DailyReport => {
  const o = r as Record<string, unknown>;
  return {
    id: str(o.id),
    number: str(o.report_number),
    date: str(o.report_date),
    status: (str(o.status) || "DRAFT") as DailyReport["status"],
    weather: (strOrNull(o.weather_condition) as DailyReport["weather"]) ?? null,
  };
};

export const toIncident = (i: S["SiteIncident"]): SiteIncident => ({
  id: i.id,
  date: i.incident_date,
  type: i.incident_type ?? "other",
  severity: i.severity ?? "LOW",
  description: i.description,
  immediateActions: str(i.immediate_actions),
  isResolved: i.is_resolved ?? false,
});

export const toNc = (n: S["NonConformity"]): NonConformity => ({
  id: n.id,
  number: n.nc_number,
  title: n.title,
  description: n.description,
  severity: n.severity ?? "MINOR",
  status: n.status,
  location: str(n.location_in_site),
  deadline: strOrNull(n.deadline),
  actions: (n.corrective_actions ?? []).map((a) => ({ id: a.id, description: a.description, status: a.status ?? "PENDING", dueDate: strOrNull(a.due_date) })),
});

export const toExpense = (e: S["Expense"]): Expense => ({
  id: e.id,
  description: e.description,
  amount: { amount: str(e.amount, "0"), currency: str(e.currency, "XAF") || "XAF" },
  category: str(e.category),
  date: e.expense_date,
  payee: str(e.payee_name),
  status: e.status,
});

export const toStep = (s: S["ApprovalStep"]): ApprovalStep => ({
  id: s.id,
  number: s.step_number,
  approverId: s.approver,
  approverEmail: s.approver_email,
  status: s.status ?? "PENDING",
  comments: str(s.comments),
  reviewedAt: strOrNull(s.reviewed_at),
  version: s.version,
});

export const toWorkflow = (w: S["ApprovalWorkflow"]): ApprovalWorkflow => ({
  id: w.id,
  title: w.title,
  status: w.status ?? "ACTIVE",
  steps: (w.steps ?? []).map(toStep),
  version: w.version,
});

const ROLE: Record<string, string> = {
  PROJECT_MANAGER: "CP",
  ENGINEER: "ING",
  FINANCIER: "FIN",
  DOCUMENT_CONTROLLER: "DOC",
  FIELD_TECHNICIAN: "TEC",
  CLIENT: "CLI",
  SUPPLIER: "FOU",
  SUBCONTRACTOR: "STR",
};

export const toMember = (m: S["ProjectMembership"]): ProjectMember => ({
  userId: m.user,
  name: str(m.user_name) || m.user_email,
  email: m.user_email,
  role: ROLE[m.role ?? ""] ?? str(m.role),
});

const paged = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize, search: q.search });

export class HttpOperationsRepository implements OperationsRepository {
  constructor(private readonly api: ApiClient) {}

  private p(projectId: string) {
    return { project_pk: projectId };
  }

  async members(projectId: string) {
    const r = await call(this.api.GET("/api/v1/projects/{project_pk}/members/", { params: { path: this.p(projectId), query: { page_size: 100 } } }));
    return toPage(r, toMember).items;
  }

  async tasks(projectId: string, q: PageQuery & { status?: string }) {
    const query = { ...paged(q), status: q.status ? [q.status as TaskStatus] : undefined, ordering: "planned_start" };
    return toPage(await call(this.api.GET("/api/v1/projects/{project_pk}/tasks/", { params: { path: this.p(projectId), query } })), toTask);
  }

  async createTask(projectId: string, d: TaskDraft) {
    const body = {
      name: d.name,
      priority: d.priority,
      planned_start: d.plannedStart || null,
      planned_end: d.plannedEnd || null,
      assigned_to: d.assigneeId || null,
    } as S["TaskCreateRequest"];
    await call(this.api.POST("/api/v1/projects/{project_pk}/tasks/", { params: { path: this.p(projectId) }, body }));
  }

  /** Contract gap: documented with a full TaskRequest body and a Task response; the API takes {status}. */
  async setTaskStatus(task: ProjectTask, status: TaskStatus) {
    await call(
      this.api.POST("/api/v1/projects/{project_pk}/tasks/{id}/update_status/", { params: { path: { project_pk: task.projectId, id: task.id } }, body: { status } as never }),
    );
  }

  async reports(projectId: string, q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/projects/{project_pk}/reports/", { params: { path: this.p(projectId), query: { ...paged(q), ordering: "-report_date" } } })), toReport);
  }

  async createReport(projectId: string, d: DailyReportDraft) {
    const body: S["DailyReportCreateRequest"] = { report_date: d.date, weather_condition: d.weather, works_summary: d.worksSummary, problems_encountered: d.problems };
    return toReport((await call(this.api.POST("/api/v1/projects/{project_pk}/reports/", { params: { path: this.p(projectId) }, body }))) as never);
  }

  /** Contract gap: workflow actions are documented with a full DailyReportRequest body. */
  async reportAction(projectId: string, r: DailyReport, action: "submit" | "approve" | "reject", reason = "") {
    const opts = { params: { path: { project_pk: projectId, id: r.id } }, body: (action === "reject" ? { reason } : {}) as never };
    const res =
      action === "submit"
        ? await call(this.api.POST("/api/v1/projects/{project_pk}/reports/{id}/submit/", opts))
        : action === "approve"
          ? await call(this.api.POST("/api/v1/projects/{project_pk}/reports/{id}/approve/", opts))
          : await call(this.api.POST("/api/v1/projects/{project_pk}/reports/{id}/reject/", opts));
    return toReport(res);
  }

  async incidents(projectId: string, q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/projects/{project_pk}/incidents/", { params: { path: this.p(projectId), query: paged(q) } })), toIncident);
  }

  async declareIncident(projectId: string, d: IncidentDraft) {
    const body: S["SiteIncidentRequest"] = { incident_date: d.date, incident_type: d.type, severity: d.severity, description: d.description, immediate_actions: d.immediateActions };
    return toIncident(await call(this.api.POST("/api/v1/projects/{project_pk}/incidents/", { params: { path: this.p(projectId) }, body })));
  }

  async nonConformities(projectId: string, q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/projects/{project_pk}/non-conformities/", { params: { path: this.p(projectId), query: paged(q) } })), toNc);
  }

  async declareNc(projectId: string, d: NcDraft) {
    const body: S["NonConformityRequest"] = { title: d.title, description: d.description, severity: d.severity, location_in_site: d.location };
    return toNc(await call(this.api.POST("/api/v1/projects/{project_pk}/non-conformities/", { params: { path: this.p(projectId) }, body })));
  }

  /** Contract gap: documented with a NonConformityRequest body; the API takes {description, due_date}. */
  async addCorrectiveAction(projectId: string, nc: NonConformity, description: string, dueDate: string) {
    await call(
      this.api.POST("/api/v1/projects/{project_pk}/non-conformities/{id}/corrective-actions/", {
        params: { path: { project_pk: projectId, id: nc.id } },
        body: { description, due_date: dueDate || null } as never,
      }),
    );
  }

  async resolveNc(projectId: string, nc: NonConformity) {
    return toNc(await call(this.api.POST("/api/v1/projects/{project_pk}/non-conformities/{id}/resolve/", { params: { path: { project_pk: projectId, id: nc.id } }, body: {} as never })));
  }

  /** Budget, summary and retention responses are untyped in the contract (GenericObject): read defensively. */
  async financeOverview(projectId: string, withRetention: boolean): Promise<ProjectFinanceOverview> {
    const path = { project_id: projectId };
    const [budget, summary, retention] = await Promise.all([
      call(this.api.GET("/api/v1/projects/{project_id}/budget/status/", { params: { path } })),
      call(this.api.GET("/api/v1/projects/{project_id}/finance/summary/", { params: { path } })),
      withRetention ? call(this.api.GET("/api/v1/projects/{project_id}/finance/retention/", { params: { path } })) : Promise.resolve(null),
    ]);
    const b = obj(budget);
    const s = obj(summary);
    const r = retention === null ? null : obj(retention);
    return {
      budget: { total: XAF(b.total_budget), committed: XAF(b.committed), actual: XAF(b.actual), remaining: XAF(b.remaining) },
      invoicing: { invoiced: XAF(s.invoiced), paid: XAF(s.paid), outstanding: XAF(s.outstanding) },
      retention: r && { withheld: XAF(r.total_withheld), released: XAF(r.released), outstanding: XAF(r.outstanding) },
    };
  }

  async expenses(projectId: string, q: PageQuery & { status?: string }) {
    const query = { page: q.page, page_size: q.pageSize, project: projectId, status: q.status as S["ExpenseStatusEnum"] | undefined };
    return toPage(await call(this.api.GET("/api/v1/expenses/", { params: { query } })), toExpense);
  }

  /** Contract gap: approve is documented with a full ExpenseRequest body. */
  async approveExpense(e: Expense) {
    return toExpense(await call(this.api.POST("/api/v1/expenses/{id}/approve/", { params: { path: { id: e.id } }, body: {} as never })));
  }

  /** Contract gap: documented with ApprovalWorkflowRequest {title}; the API reads {steps:[{step_number, approver_id}]}. */
  async startCircuit(documentId: string, approverIds: readonly string[]) {
    const body = { steps: approverIds.map((approver_id, i) => ({ step_number: i + 1, approver_id })) };
    return toWorkflow(await call(this.api.POST("/api/v1/{doc_id}/workflow/", { params: { path: { doc_id: documentId } }, body: body as never })));
  }

  /** Contract gap: the request body {decision, comments} and the If-Match header are not documented. */
  async reviewStep(step: ApprovalStep, decision: "approved" | "rejected", comments: string) {
    return toStep(
      await call(
        this.api.POST("/api/v1/steps/{step_id}/review/", {
          params: { path: { step_id: step.id } },
          body: { decision, comments } as never,
          headers: { "If-Match": ifMatch(step) },
        }),
      ),
    );
  }
}
