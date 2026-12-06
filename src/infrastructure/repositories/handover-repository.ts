import { type HandoverRepository } from "@/domain/handover/ports";
import { type Defect, type DefectInput, type DefectSeverity, type DefectStatus, type Warranty } from "@/domain/handover/types";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { type ApiClient } from "../api/client";
import { planned } from "../api/planned";
import { arr, obj, str, strOrNull, toPage } from "./mappers";

type Raw = Record<string, unknown>;
type RawPage = { count: number; next?: string | null; previous?: string | null; results: Raw[] } | Raw[];

const toWarranty = (r: Raw): Warranty => {
  const p = obj(r.project);
  return { projectId: str(p.id), projectName: str(p.name), handoverDate: str(r.handover_date), warrantyEndsAt: str(r.warranty_ends_at), retentionReleaseOn: strOrNull(r.retention_release_on) };
};

export const toDefect = (r: Raw): Defect => {
  const p = obj(r.project);
  return {
    id: str(r.id),
    reference: str(r.reference),
    projectId: str(p.id),
    projectName: str(p.name),
    title: str(r.title),
    description: str(r.description),
    location: str(r.location),
    severity: str(r.severity, "MINOR") as DefectSeverity,
    status: str(r.status, "REPORTED") as DefectStatus,
    reportedAt: str(r.reported_at),
    reportedByName: str(obj(r.reported_by).name),
    responseDueAt: strOrNull(r.response_due_at),
    resolutionNote: str(r.resolution_note),
    allowedTransitions: arr(r.allowed_transitions).map((s) => str(s) as DefectStatus),
  };
};

/** Planned endpoints (handover and warranty, Wave 4); shapes mirrored by the e2e mock API. */
export class HttpHandoverRepository implements HandoverRepository {
  constructor(private readonly api: ApiClient) {}
  async warranties(organizationId: string) {
    return arr(await planned(this.api, "GET /api/v1/handover/warranties/", { query: { organization: organizationId } })).map((r) => toWarranty(obj(r)));
  }
  async defects(organizationId: string, q: PageQuery & { status?: "open" | "all" }): Promise<Page<Defect>> {
    const raw = (await planned(this.api, "GET /api/v1/handover/defects/", { query: { organization: organizationId, page: q.page, page_size: q.pageSize, status: q.status } })) as RawPage;
    return toPage(raw, (r) => toDefect(obj(r)));
  }
  async report(organizationId: string, d: DefectInput) {
    const body = { organization: organizationId, project: d.projectId, title: d.title, description: d.description, location: d.location, severity: d.severity };
    return toDefect(obj(await planned(this.api, "POST /api/v1/handover/defects/", { body })));
  }
  async move(organizationId: string, defect: Defect, to: DefectStatus, note: string) {
    return toDefect(obj(await planned(this.api, "POST /api/v1/handover/defects/{id}/transition/", { path: { id: defect.id }, body: { organization: organizationId, to, note } })));
  }
}
