import { type ApprovalRepository } from "@/domain/approvals/ports";
import { type ApprovalHistoryEntry, type ApprovalItem, type ApprovalKind, type ApprovalState, type Decision, type DecisionBlock, type InboxFilters } from "@/domain/approvals/types";
import { type CalendarRepository } from "@/domain/calendar/ports";
import { type CalendarEvent, type CalendarKind, type CalendarRange } from "@/domain/calendar/types";
import { type SearchRepository } from "@/domain/search/ports";
import { type SearchHit, type SearchQuery, type SearchType } from "@/domain/search/types";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { type ApiClient } from "../api/client";
import { planned } from "../api/planned";
import { arr, bool, num, obj, str, strOrNull, toPage } from "./mappers";

/* Planned contract (Sprint 20 backend, not yet in openapi.yml): every field is read defensively. */
type Raw = Record<string, unknown>;
type RawPage = { count: number; next?: string | null; previous?: string | null; results: Raw[] } | Raw[];
const asPage = <T>(raw: unknown, map: (r: Raw) => T): Page<T> => toPage(raw as RawPage, (r) => map(obj(r)));
const list = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize });

const toHistory = (r: Raw): ApprovalHistoryEntry => ({
  step: num(r.step, 1),
  stepName: str(r.step_name),
  actorName: str(r.actor_name),
  decision: str(r.decision, "SUBMITTED") as ApprovalHistoryEntry["decision"],
  comment: str(r.comment),
  at: str(r.at),
});

export const toApprovalItem = (r: Raw): ApprovalItem => {
  const requester = obj(r.requested_by);
  const project = obj(r.project);
  return {
    id: str(r.id),
    kind: str(r.kind) as ApprovalKind,
    objectId: str(r.object_id),
    reference: str(r.reference),
    title: str(r.title),
    projectId: strOrNull(project.id),
    projectName: strOrNull(project.name),
    requestedById: str(requester.id),
    requestedByName: str(requester.name),
    requestedAt: str(r.requested_at),
    dueAt: strOrNull(r.due_at),
    amount: r.amount != null && r.amount !== "" && r.currency ? { amount: str(r.amount), currency: str(r.currency) } : null,
    step: num(r.step, 1),
    steps: num(r.steps, 1),
    stepName: str(r.step_name),
    state: str(r.state, "PENDING") as ApprovalState,
    canDecide: bool(r.can_decide),
    blockedBy: strOrNull(r.blocked_by) as DecisionBlock | null,
    version: num(r.version, 1),
    history: arr(r.history).map((h) => toHistory(obj(h))),
  };
};

export class HttpApprovalRepository implements ApprovalRepository {
  constructor(private readonly api: ApiClient) {}
  async inbox(organizationId: string, f: InboxFilters, q: PageQuery) {
    const query = { ...list(q), organization: organizationId, state: f.state, kind: f.kind, project: f.projectId };
    return asPage(await planned(this.api, "GET /api/v1/workflows/inbox/", { query }), toApprovalItem);
  }
  async item(organizationId: string, id: string) {
    return toApprovalItem(obj(await planned(this.api, "GET /api/v1/workflows/inbox/{id}/", { path: { id }, query: { organization: organizationId } })));
  }
  async decide(organizationId: string, item: ApprovalItem, decision: Decision, comment: string) {
    const body = { organization: organizationId, decision, comment, version: item.version };
    return toApprovalItem(obj(await planned(this.api, "POST /api/v1/workflows/inbox/{id}/decision/", { path: { id: item.id }, body })));
  }
}

export const toSearchHit = (r: Raw): SearchHit => {
  const project = obj(r.project);
  return {
    type: str(r.type) as SearchType,
    id: str(r.id),
    title: str(r.title),
    snippet: str(r.snippet),
    projectId: strOrNull(project.id),
    projectName: strOrNull(project.name),
    updatedAt: strOrNull(r.updated_at),
  };
};

export class HttpSearchRepository implements SearchRepository {
  constructor(private readonly api: ApiClient) {}
  async search(organizationId: string, s: SearchQuery, q: PageQuery) {
    const query = { ...list(q), organization: organizationId, q: s.q, type: s.type, project: s.projectId };
    return asPage(await planned(this.api, "GET /api/v1/search/", { query }), toSearchHit);
  }
}

export const toCalendarEvent = (r: Raw): CalendarEvent => {
  const project = obj(r.project);
  return {
    id: str(r.id),
    kind: str(r.kind) as CalendarKind,
    title: str(r.title),
    start: str(r.start),
    end: strOrNull(r.end),
    allDay: bool(r.all_day),
    projectId: strOrNull(project.id),
    projectName: strOrNull(project.name),
    location: strOrNull(r.location),
  };
};

export class HttpCalendarRepository implements CalendarRepository {
  constructor(private readonly api: ApiClient) {}
  async events(organizationId: string, range: CalendarRange, f: { projectId?: string; kinds?: readonly CalendarKind[] }) {
    const query = { organization: organizationId, from: range.from, to: range.to, project: f.projectId, kind: f.kinds?.length ? f.kinds.join(",") : undefined };
    const raw = await planned(this.api, "GET /api/v1/my-workspace/calendar/", { query });
    const items = Array.isArray(raw) ? raw : arr(obj(raw).results);
    return items.map((r) => toCalendarEvent(obj(r)));
  }
}
