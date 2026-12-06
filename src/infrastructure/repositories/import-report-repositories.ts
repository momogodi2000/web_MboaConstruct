import { type ImportRepository } from "@/domain/imports/ports";
import { type ImportIssue, type ImportJob, type ImportKind, type ImportStatus, type ImportTemplate } from "@/domain/imports/types";
import { type ReportRepository } from "@/domain/reports/ports";
import { type ExportFormat, type ExportJob, type ExportRequest, type ExportStatus, type ReportFrequency, type ReportLanguage, type ScheduledReport, type ScheduledReportInput } from "@/domain/reports/types";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call } from "../api/client";
import { planned } from "../api/planned";
import { type components } from "../api/schema.generated";
import { arr, bool, num, obj, str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];
type Raw = Record<string, unknown>;
type RawPage = { count: number; next?: string | null; previous?: string | null; results: Raw[] } | Raw[];
const list = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize });

// ----- imports (planned contract, Sprint 21 backend) -----

const toTemplate = (r: Raw): ImportTemplate => ({
  kind: str(r.kind) as ImportKind,
  columns: arr(r.columns).map((c) => {
    const o = obj(c);
    return { name: str(o.name), required: bool(o.required), type: str(o.type, "text") };
  }),
  maxBytes: num(r.max_bytes, 0),
  maxRows: num(r.max_rows, 0),
  formats: arr(r.formats).map((f) => str(f).toLowerCase()),
  needsProject: bool(r.needs_project),
});

const toIssue = (r: Raw): ImportIssue => ({ row: num(r.row), column: strOrNull(r.column), code: str(r.code), message: str(r.message) });

export const toImportJob = (r: Raw): ImportJob => ({
  id: str(r.id),
  kind: str(r.kind) as ImportKind,
  fileName: str(r.file_name),
  status: str(r.status, "UPLOADED") as ImportStatus,
  rowsTotal: num(r.rows_total),
  rowsValid: num(r.rows_valid),
  rowsInvalid: num(r.rows_invalid),
  rowsImported: num(r.rows_imported),
  projectId: strOrNull(r.project),
  createdAt: str(r.created_at),
  createdByName: str(obj(r.created_by).name),
  issues: arr(r.issues).map((i) => toIssue(obj(i))),
});

export class HttpImportRepository implements ImportRepository {
  constructor(private readonly api: ApiClient) {}
  async templates(organizationId: string) {
    const raw = await planned(this.api, "GET /api/v1/imports/templates/", { query: { organization: organizationId } });
    return (Array.isArray(raw) ? raw : arr(obj(raw).results)).map((t) => toTemplate(obj(t)));
  }
  async jobs(organizationId: string, q: PageQuery): Promise<Page<ImportJob>> {
    return toPage((await planned(this.api, "GET /api/v1/imports/", { query: { ...list(q), organization: organizationId } })) as RawPage, (r) => toImportJob(obj(r)));
  }
  async job(organizationId: string, id: string) {
    return toImportJob(obj(await planned(this.api, "GET /api/v1/imports/{id}/", { path: { id }, query: { organization: organizationId } })));
  }
  async upload(organizationId: string, kind: ImportKind, file: File, projectId: string | null) {
    const form = new FormData();
    form.set("organization", organizationId);
    form.set("kind", kind);
    if (projectId) form.set("project", projectId);
    form.set("file", file, file.name);
    return toImportJob(obj(await planned(this.api, "POST /api/v1/imports/", { body: form })));
  }
  async confirm(organizationId: string, id: string) {
    return toImportJob(obj(await planned(this.api, "POST /api/v1/imports/{id}/confirm/", { path: { id }, body: { organization: organizationId } })));
  }
  async cancel(organizationId: string, id: string) {
    return toImportJob(obj(await planned(this.api, "POST /api/v1/imports/{id}/cancel/", { path: { id }, body: { organization: organizationId } })));
  }
}

// ----- reports (contract: /api/v1/reports/export/ and /api/v1/scheduled-reports/) -----

const FORMATS = new Set(["xlsx", "csv", "pdf"]);

export function toExportJob(j: S["ExportJob"]): ExportJob {
  const p = obj(j.parameters);
  const format = str(p.format).toLowerCase();
  return {
    id: j.id,
    reportType: j.report_type,
    format: FORMATS.has(format) ? (format as ExportFormat) : null,
    projectId: strOrNull(p.project),
    status: j.status as ExportStatus,
    errorMessage: j.error_message,
    createdAt: j.created_at,
    completedAt: j.completed_at,
    fileSizeBytes: j.file_size_bytes,
  };
}

export function toScheduledReport(r: S["ScheduledReport"]): ScheduledReport {
  return {
    id: r.id,
    organizationId: r.organization,
    name: r.name,
    projectId: r.project ?? null,
    frequency: (r.frequency ?? "MONTHLY") as ReportFrequency,
    language: (r.language ?? "fr") as ReportLanguage,
    recipients: arr(r.recipient_emails).map((e) => str(e)),
    isActive: r.is_active ?? true,
    lastSentPeriod: r.last_sent_period,
    createdAt: r.created_at,
  };
}

export class HttpReportRepository implements ReportRepository {
  constructor(private readonly api: ApiClient) {}
  async requestExport(organizationId: string, r: ExportRequest) {
    const parameters: Record<string, string> = { format: r.format, language: r.language };
    if (r.projectId) parameters.project = r.projectId;
    return toExportJob(await call(this.api.POST("/api/v1/reports/export/", { body: { organization: organizationId, report_type: r.dataset, parameters } })));
  }
  async exportJob(id: string) {
    return toExportJob(await call(this.api.GET("/api/v1/reports/export/{id}/", { params: { path: { id } } })));
  }
  async download(id: string) {
    return (await call(this.api.GET("/api/v1/reports/export/{id}/download/", { params: { path: { id } }, parseAs: "blob" }))) as unknown as Blob;
  }
  async schedules(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/scheduled-reports/", { params: { query: list(q) } })), toScheduledReport);
  }
  async createSchedule(organizationId: string, i: ScheduledReportInput) {
    const body = { organization: organizationId, project: i.projectId, name: i.name, frequency: i.frequency, language: i.language, recipient_emails: [...i.recipients], is_active: i.isActive };
    return toScheduledReport(await call(this.api.POST("/api/v1/scheduled-reports/", { body })));
  }
  async updateSchedule(id: string, p: Partial<ScheduledReportInput>) {
    const body: Record<string, unknown> = {};
    if (p.name !== undefined) body.name = p.name;
    if (p.isActive !== undefined) body.is_active = p.isActive;
    if (p.frequency !== undefined) body.frequency = p.frequency;
    if (p.language !== undefined) body.language = p.language;
    if (p.recipients !== undefined) body.recipient_emails = [...p.recipients];
    return toScheduledReport(await call(this.api.PATCH("/api/v1/scheduled-reports/{id}/", { params: { path: { id } }, body })));
  }
  async deleteSchedule(id: string) {
    await call(this.api.DELETE("/api/v1/scheduled-reports/{id}/", { params: { path: { id } } }));
  }
}
