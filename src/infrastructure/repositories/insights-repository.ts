import { type InsightsRepository } from "@/domain/insights/ports";
import {
  type BimElement,
  type BimFile,
  type BudgetAnomaly,
  type Certification,
  type ComplianceChecklist,
  type DelayRisk,
  type Guarantee,
  type Health,
  type ItemStatus,
  type LeaveRequest,
  type PortfolioKpis,
  type ProjectDashboard,
  type SCurve,
  type Vec3,
} from "@/domain/insights/types";
import { type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call, callLoose } from "../api/client";
import { type components } from "../api/schema.generated";
import { arr, bool, num, numOrNull, obj, str, toPage } from "./mappers";

type S = components["schemas"];

const XAF = (v: unknown, currency = "XAF") => ({ amount: str(v, "0"), currency });
const HEALTH: readonly Health[] = ["on_track", "late", "over_budget", "critical"];
const health = (v: unknown): Health => (HEALTH.includes(v as Health) ? (v as Health) : "on_track");

export const toPortfolio = (k: S["PortfolioKPI"]): PortfolioKpis => ({
  totalProjects: k.total_projects,
  activeProjects: k.active_projects,
  onTrack: k.on_track_count ?? 0,
  late: k.late_count ?? 0,
  overBudget: k.over_budget_count ?? 0,
  totalBudget: XAF(k.total_budget),
  totalActual: XAF(k.total_actual),
  utilizationPercent: numOrNull(k.budget_utilization_percent),
  projects: (k.projects ?? []).map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    status: p.status,
    completionPercent: num(p.completion_percent),
    budget: XAF(p.budget),
    actual: XAF(p.actual),
    variancePercent: numOrNull(p.budget_variance_percent),
    cpi: numOrNull(p.cpi),
    spi: numOrNull(p.spi),
    delayedTasks: p.delayed_tasks,
    health: health(p.health_status),
  })),
});

/** GET projects/{id}/dashboard/ is untyped in the contract (GenericObjectResponse): read defensively. */
export function toDashboard(raw: Record<string, unknown>): ProjectDashboard {
  const tasks = obj(raw.tasks);
  const q = obj(raw.quality_hse);
  const delays = obj(raw.delays);
  const snap = raw.latest_health_snapshot ? obj(raw.latest_health_snapshot) : null;
  return {
    completionPercent: num(obj(raw.project).completion_percent),
    tasks: { total: num(tasks.total), done: num(tasks.done), inProgress: num(tasks.in_progress), todo: num(tasks.todo), overdue: num(tasks.overdue) },
    openNc: num(q.open_nc_count),
    openIncidents: num(q.open_incident_count),
    delayEvents: num(delays.event_count),
    daysLost: num(delays.total_days_lost),
    totalRisks: num(obj(raw.risks).total_risks),
    health: snap ? { status: str(snap.health_status), score: numOrNull(snap.health_score) } : null,
  };
}

/** GET projects/{id}/s-curve/ is untyped: {currency, points: [{date, planned_value, earned_value, actual_cost}]}. */
export function toSCurve(raw: Record<string, unknown>): SCurve {
  return {
    currency: str(raw.currency, "XAF"),
    points: arr(raw.points)
      .map(obj)
      .filter((p) => typeof p.date === "string")
      .map((p) => ({ date: str(p.date), planned: num(p.planned_value), earned: numOrNull(p.earned_value), actual: numOrNull(p.actual_cost) })),
  };
}

const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const toAnomaly = (a: S["BudgetAnomaly"]): BudgetAnomaly => ({
  id: a.id,
  type: a.anomaly_type,
  description: a.description,
  amount: a.affected_amount ? XAF(a.affected_amount) : null,
  severity: SEVERITIES.includes(a.severity as never) ? (a.severity as BudgetAnomaly["severity"]) : "LOW",
  isResolved: a.is_resolved ?? false,
  detectedAt: a.created_at,
});

export const toDelayRisk = (r: S["DelayRisk"]): DelayRisk => ({ id: r.id, analysisDate: r.analysis_date ?? null, score: num(r.risk_score), delayDays: r.estimated_delay_days });

export const toBimFile = (f: S["BIMFile"]): BimFile => ({
  id: f.id,
  filename: f.filename,
  format: f.file_format ?? "OTHER",
  status: f.processing_status,
  isCurrent: f.is_current ?? false,
  projectId: f.project,
});

const vec = (v: unknown): Vec3 | null => {
  const a = arr(v).map((x) => numOrNull(x));
  return a.length === 3 && a.every((x) => x !== null) ? (a as unknown as Vec3) : null;
};

/** bounding_box is untyped in the contract; the IFC processor writes {min: [x,y,z], max: [x,y,z]}. */
export const toBimElement = (e: S["BIMElement"]): BimElement => {
  const b = obj(e.bounding_box);
  const min = vec(b.min);
  const max = vec(b.max);
  return { id: e.id, guid: e.ifc_guid, type: e.element_type, name: str(e.element_name), storey: str(e.storey), box: min && max ? { min, max } : null };
};

export const toCertification = (c: S["WorkerCertification"]): Certification => ({
  id: c.id,
  workerId: c.worker,
  name: c.certification_name,
  issuedBy: str(c.issued_by),
  expiry: c.expiry_date ?? null,
  isValid: c.is_valid,
});

export const toLeave = (l: S["LeaveRequest"]): LeaveRequest => ({
  id: l.id,
  workerId: l.worker_id,
  type: l.leave_type ?? "OTHER",
  start: l.start_date,
  end: l.end_date,
  reason: str(l.reason),
  status: l.status,
});

export const toGuarantee = (g: S["PerformanceGuarantee"]): Guarantee => ({
  id: g.id,
  type: g.guarantee_type ?? "OTHER",
  bank: str(g.bank_name),
  reference: str(g.reference_number),
  amount: XAF(g.amount, g.currency || "XAF"),
  expiry: g.expiry_date ?? null,
  status: g.status ?? "ACTIVE",
  projectId: g.project,
});

export const toChecklist = (c: S["ComplianceChecklist"]): ComplianceChecklist => ({
  id: c.id,
  title: c.title,
  phase: c.phase ?? "EXECUTION",
  status: c.status ?? "PENDING",
  projectId: c.project ?? null,
  items: c.items.map((i) => ({ id: i.id, description: i.description, mandatory: bool(i.is_mandatory), status: i.status ?? "PENDING" })),
});

const q = (query: PageQuery) => ({ page: query.page, page_size: query.pageSize });

export class HttpInsightsRepository implements InsightsRepository {
  constructor(private readonly api: ApiClient) {}

  async portfolio(orgId: string) {
    return toPortfolio(await call(this.api.GET("/api/v1/organizations/{org_id}/portfolio-kpis/", { params: { path: { org_id: orgId } } })));
  }

  async projectDashboard(projectId: string) {
    return toDashboard(await callLoose(this.api.GET("/api/v1/projects/{project_id}/dashboard/", { params: { path: { project_id: projectId } } })));
  }

  async sCurve(projectId: string) {
    return toSCurve(await callLoose(this.api.GET("/api/v1/projects/{project_id}/s-curve/", { params: { path: { project_id: projectId } } })));
  }

  async anomalies(projectId: string, query: PageQuery) {
    const raw = await call(this.api.GET("/api/v1/ai/projects/{project_id}/anomalies/", { params: { path: { project_id: projectId }, query: { ...q(query), ordering: "-created_at" } } }));
    return toPage(raw, toAnomaly);
  }

  async delayRisks(projectId: string, query: PageQuery) {
    const raw = await call(this.api.GET("/api/v1/ai/projects/{project_id}/delay-risk/", { params: { path: { project_id: projectId }, query: q(query) } }));
    return toPage(raw, toDelayRisk);
  }

  /** The BIM file list has no project filter in the contract (gap): the screen filters by project. */
  async bimFiles(query: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/bim/files/", { params: { query: q(query) } })), toBimFile);
  }

  async bimElements(fileId: string, query: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/bim/files/{file_id}/elements/", { params: { path: { file_id: fileId }, query: q(query) } })), toBimElement);
  }

  /** Certifications and leave carry only a worker id (gap): names come from the worker register (M12-01). */
  async workers(orgId: string) {
    const raw = await call(this.api.GET("/api/v1/workforce/{organization_id}/workers/", { params: { path: { organization_id: orgId }, query: { page: 1, page_size: 100 } } }));
    return new Map(toPage(raw, (w) => [w.id, `${w.first_name} ${w.last_name}`.trim()] as const).items);
  }

  async certifications(orgId: string, query: PageQuery & { valid?: boolean }) {
    const raw = await call(
      this.api.GET("/api/v1/workforce/{organization_id}/worker-certifications/", {
        params: { path: { organization_id: orgId }, query: { ...q(query), ordering: "expiry_date", is_valid: query.valid } },
      }),
    );
    return toPage(raw, toCertification);
  }

  async leaveRequests(orgId: string, query: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/workforce/{organization_id}/leave-requests/", { params: { path: { organization_id: orgId }, query: q(query) } })), toLeave);
  }

  /** approve/reject are documented with a full LeaveRequest body and response; the API takes {} / {reason} and answers {status} (gap). */
  async decideLeave(orgId: string, leave: LeaveRequest, decision: "approve" | "reject", reason = "") {
    const params = { path: { organization_id: orgId, id: leave.id } };
    if (decision === "approve") await call(this.api.POST("/api/v1/workforce/{organization_id}/leave-requests/{id}/approve/", { params, body: {} as never }));
    else await call(this.api.POST("/api/v1/workforce/{organization_id}/leave-requests/{id}/reject/", { params, body: { reason } as never }));
  }

  async guarantees(orgId: string, query: PageQuery) {
    const raw = await call(this.api.GET("/api/v1/compliance/{organization_id}/guarantees/", { params: { path: { organization_id: orgId }, query: { ...q(query), ordering: "expiry_date" } } }));
    return toPage(raw, toGuarantee);
  }

  async checklists(orgId: string, query: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/compliance/{organization_id}/checklists/", { params: { path: { organization_id: orgId }, query: q(query) } })), toChecklist);
  }

  async setItemStatus(orgId: string, checklistId: string, itemId: string, status: ItemStatus) {
    await call(
      this.api.POST("/api/v1/compliance/{organization_id}/checklists/{id}/items/{item_id}/set-status/", {
        params: { path: { organization_id: orgId, id: checklistId, item_id: itemId } },
        body: { status, evidence_notes: "", document_storage_key: "" },
      }),
    );
  }
}
