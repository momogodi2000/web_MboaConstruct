import { type Page, type PageQuery } from "@/domain/shared/page";
import { type HelpCenterRepository, type SupportConsoleRepository, type SupportRepository } from "@/domain/support/ports";
import {
  type AccessRequest,
  type AccessStatus,
  type CannedResponse,
  type ChatMessage,
  type Complaint,
  type ComplaintType,
  type Conversation,
  type ConversationStatus,
  type CustomerProfile,
  type Department,
  type DepartmentCode,
  type EscalationType,
  type Feedback,
  type FeedbackStatus,
  type FeedbackType,
  type Incident,
  type IncidentComponent,
  type IncidentStatus,
  type InternalNote,
  type KbAdminArticle,
  type KbArticle,
  type KbArticleSummary,
  type KbCategory,
  type KbStatus,
  type NewTicket,
  type Priority,
  type PublicRequest,
  type Satisfaction,
  type SlaPolicy,
  type SuccessAccount,
  type SupportAgent,
  type SupportCategory,
  type SupportMetric,
  type Ticket,
  type TicketChannel,
  type TicketEvent,
  type TicketFilters,
  type TicketMessage,
  type TicketStatus,
} from "@/domain/support/types";
import { type ApiClient } from "../api/client";
import { planned } from "../api/planned";
import { arr, bool, num, numOrNull, obj, str, strOrNull, toPage } from "./mappers";

/* Planned contract (not yet in openapi.yml): every field is read defensively. */
type Raw = Record<string, unknown>;
type RawPage = { count: number; next?: string | null; previous?: string | null; results: Raw[] } | Raw[];

const asPage = <T>(raw: unknown, map: (r: Raw) => T): Page<T> => toPage(raw as RawPage, (r) => map(obj(r)));
const asList = <T>(raw: unknown, map: (r: Raw) => T): T[] => {
  const o = obj(raw);
  const items = Array.isArray(raw) ? raw : arr(o.results);
  return items.map((r) => map(obj(r)));
};
const strs = (v: unknown): string[] => arr(v).map((x) => str(x)).filter(Boolean);

export const toTicket = (r: Raw): Ticket => ({
  id: str(r.id),
  reference: str(r.reference),
  subject: str(r.subject),
  description: str(r.description),
  status: (str(r.status) || "NEW") as TicketStatus,
  priority: (str(r.priority) || "P3") as Priority,
  department: (str(r.department) || "GENERAL") as DepartmentCode,
  categoryName: str(r.category_name),
  module: str(r.module),
  channel: (str(r.channel) || "WEB") as TicketChannel,
  organizationId: strOrNull(r.organization),
  organizationName: str(r.organization_name),
  projectId: strOrNull(r.project),
  requesterName: str(r.requester_name),
  requesterEmail: str(r.requester_email),
  sharedWithOrganization: bool(r.shared_with_organization),
  assigneeName: str(r.assignee_name),
  createdAt: str(r.created_at),
  updatedAt: str(r.updated_at),
  firstResponseAt: strOrNull(r.first_response_at),
  firstResponseDue: strOrNull(r.first_response_due),
  resolutionDue: strOrNull(r.resolution_due),
  resolvedAt: strOrNull(r.resolved_at),
  resolutionSummary: str(r.resolution_summary),
  satisfactionRated: bool(r.satisfaction_rated),
});

const toMessage = (r: Raw): TicketMessage => ({ id: str(r.id), authorName: str(r.author_name), fromStaff: bool(r.from_staff), body: str(r.body), createdAt: str(r.created_at) });
const toNote = (r: Raw): InternalNote => ({ id: str(r.id), authorName: str(r.author_name), body: str(r.body), createdAt: str(r.created_at) });
const toEvent = (r: Raw): TicketEvent => ({
  id: str(r.id),
  kind: str(r.kind),
  fromStatus: (strOrNull(r.from_status) as TicketStatus | null) ?? null,
  toStatus: (strOrNull(r.to_status) as TicketStatus | null) ?? null,
  actorName: str(r.actor_name),
  note: str(r.note),
  createdAt: str(r.created_at),
});
const toDepartment = (r: Raw): Department => ({ code: str(r.code) as DepartmentCode, name: str(r.name), hours: str(r.hours), isOnline: bool(r.is_online) });
const toCategory = (r: Raw): SupportCategory => ({ id: str(r.id), name: str(r.name), department: str(r.department) as DepartmentCode, parentId: strOrNull(r.parent) });
const toKbCategory = (r: Raw): KbCategory => ({ slug: str(r.slug), name: str(r.name), description: str(r.description), articleCount: num(r.article_count) });
const toKbSummary = (r: Raw): KbArticleSummary => ({
  slug: str(r.slug),
  title: str(r.title),
  summary: str(r.summary),
  categorySlug: str(r.category),
  categoryName: str(r.category_name),
  kind: (str(r.kind) || "ARTICLE") as KbArticleSummary["kind"],
  updatedAt: str(r.updated_at),
});
const toKbArticle = (r: Raw): KbArticle => ({ ...toKbSummary(r), body: str(r.body), videoUrl: strOrNull(r.video_url), modules: strs(r.modules) });
const toKbAdmin = (r: Raw): KbAdminArticle => ({ ...toKbSummary(r), status: (str(r.status) || "DRAFT") as KbStatus, helpfulCount: num(r.helpful_count), unhelpfulCount: num(r.unhelpful_count) });
const toIncident = (r: Raw): Incident => ({
  id: str(r.id),
  title: str(r.title),
  status: str(r.status) as IncidentStatus,
  components: strs(r.components) as IncidentComponent[],
  message: str(r.message),
  startedAt: str(r.started_at),
  resolvedAt: strOrNull(r.resolved_at),
  scheduledFor: strOrNull(r.scheduled_for),
});
const toConversation = (r: Raw): Conversation => ({
  id: str(r.id),
  status: (str(r.status) || "WAITING") as ConversationStatus,
  department: (str(r.department) || "GENERAL") as DepartmentCode,
  ticketReference: strOrNull(r.ticket_reference),
  createdAt: str(r.created_at),
});
const toChat = (r: Raw): ChatMessage => ({ id: str(r.id), seq: num(r.seq), fromStaff: bool(r.from_staff), authorName: str(r.author_name), body: str(r.body), createdAt: str(r.created_at) });
const toFeedback = (r: Raw): Feedback => ({
  id: str(r.id),
  type: str(r.type) as FeedbackType,
  title: str(r.title),
  description: str(r.description),
  module: str(r.module),
  status: (str(r.status) || "SUBMITTED") as FeedbackStatus,
  organizationName: str(r.organization_name),
  createdAt: str(r.created_at),
});
const toAccess = (r: Raw): AccessRequest => ({
  id: str(r.id),
  ticketReference: str(r.ticket_reference),
  agentName: str(r.agent_name),
  reason: str(r.reason),
  scope: str(r.scope),
  durationMinutes: num(r.duration_minutes),
  status: (str(r.status) || "PENDING") as AccessStatus,
  expiresAt: strOrNull(r.expires_at),
  createdAt: str(r.created_at),
});

/** Only the fields support_services.md §15 allows; anything else in the payload is ignored. */
export const toCustomer = (r: Raw): CustomerProfile => ({
  name: str(r.name),
  email: str(r.email),
  phone: str(r.phone),
  language: str(r.language),
  organizationName: str(r.organization_name),
  role: str(r.role),
  subscriptionStatus: str(r.subscription_status),
  planName: str(r.plan_name),
  supportTier: str(r.support_tier),
  accountStatus: str(r.account_status),
  deviceCount: numOrNull(r.device_count),
  previousTickets: numOrNull(r.previous_tickets),
  openIncidents: numOrNull(r.open_incidents),
});

const list = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize, search: q.search });

export class HttpHelpCenterRepository implements HelpCenterRepository {
  constructor(private readonly api: ApiClient) {}
  async categories() {
    return asList(await planned(this.api, "GET /api/v1/support/knowledge-base/categories/"), toKbCategory);
  }
  async articles(q: PageQuery & { category?: string; kind?: KbArticleSummary["kind"] }) {
    return asPage(await planned(this.api, "GET /api/v1/support/knowledge-base/articles/", { query: { ...list(q), category: q.category, kind: q.kind } }), toKbSummary);
  }
  async article(slug: string) {
    return toKbArticle(obj(await planned(this.api, "GET /api/v1/support/knowledge-base/articles/{slug}/", { path: { slug } })));
  }
  async vote(slug: string, helpful: boolean) {
    await planned(this.api, "POST /api/v1/support/knowledge-base/articles/{slug}/feedback/", { path: { slug }, body: { helpful } });
  }
  async submitRequest(r: PublicRequest) {
    const body = { kind: r.kind, name: r.name, email: r.email, phone: r.phone, company: r.company, country: r.country, message: r.message, preferred_date: r.preferredDate || null, consent: r.consent };
    return { reference: str(obj(await planned(this.api, "POST /api/v1/support/public-requests/", { body })).reference) };
  }
  async incidents() {
    return asList(await planned(this.api, "GET /api/v1/support/incidents/", { query: { public: true } }), toIncident);
  }
}

export class HttpSupportRepository implements SupportRepository {
  constructor(private readonly api: ApiClient) {}
  async departments() {
    return asList(await planned(this.api, "GET /api/v1/support/departments/"), toDepartment);
  }
  async categories() {
    return asList(await planned(this.api, "GET /api/v1/support/categories/"), toCategory);
  }
  async tickets(q: PageQuery & { status?: string; organization?: string; scope?: "mine" | "organization" }) {
    return asPage(await planned(this.api, "GET /api/v1/support/tickets/", { query: { ...list(q), status: q.status, organization: q.organization, scope: q.scope } }), toTicket);
  }
  async ticket(id: string) {
    return toTicket(obj(await planned(this.api, "GET /api/v1/support/tickets/{id}/", { path: { id } })));
  }
  async create(t: NewTicket) {
    const body = {
      subject: t.subject,
      description: t.description,
      department: t.department,
      category: t.categoryId || null,
      module: t.module,
      urgency: t.urgency,
      organization: t.organizationId,
      project: t.projectId,
      shared_with_organization: t.shareWithOrganization,
      diagnostics: t.diagnosticsId,
      channel: "WEB",
      expected_result: t.expected ?? "",
      actual_result: t.actual ?? "",
      steps: t.steps ?? "",
    };
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/", { body })));
  }
  async messages(id: string) {
    return asList(await planned(this.api, "GET /api/v1/support/tickets/{id}/messages/", { path: { id } }), toMessage);
  }
  async reply(id: string, body: string) {
    await planned(this.api, "POST /api/v1/support/tickets/{id}/messages/", { path: { id }, body: { body } });
  }
  async reopen(id: string, reason: string) {
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/{id}/reopen/", { path: { id }, body: { reason } })));
  }
  async cancel(id: string) {
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/{id}/cancel/", { path: { id }, body: {} })));
  }
  async rate(id: string, s: Satisfaction) {
    await planned(this.api, "POST /api/v1/support/surveys/", { body: { ticket: id, rating: s.rating, resolved: s.resolved, more_help: s.moreHelp, effort: s.effort, comment: s.comment } });
  }
  async sendDiagnostics(data: Record<string, string>) {
    return { id: str(obj(await planned(this.api, "POST /api/v1/support/diagnostics/", { body: { consent: true, items: data } })).id) };
  }
  async availability(department: DepartmentCode) {
    const r = obj(await planned(this.api, "GET /api/v1/support/conversations/availability/", { query: { department } }));
    return { online: bool(r.online), hours: str(r.hours) };
  }
  async startConversation(department: DepartmentCode, message: string) {
    return toConversation(obj(await planned(this.api, "POST /api/v1/support/conversations/", { body: { department, message } })));
  }
  async conversation(id: string) {
    return toConversation(obj(await planned(this.api, "GET /api/v1/support/conversations/{id}/", { path: { id } })));
  }
  async chatMessages(id: string, afterSeq: number) {
    return asList(await planned(this.api, "GET /api/v1/support/conversations/{id}/messages/", { path: { id }, query: { after: afterSeq } }), toChat);
  }
  async sendChat(id: string, body: string) {
    await planned(this.api, "POST /api/v1/support/conversations/{id}/messages/", { path: { id }, body: { body } });
  }
  async feedback(q: PageQuery) {
    return asPage(await planned(this.api, "GET /api/v1/support/feedback/", { query: { ...list(q), scope: "mine" } }), toFeedback);
  }
  async submitFeedback(f: { type: FeedbackType; title: string; description: string; module: string }) {
    return toFeedback(obj(await planned(this.api, "POST /api/v1/support/feedback/", { body: f })));
  }
  async accessRequests(organization: string) {
    return asList(await planned(this.api, "GET /api/v1/support/access-requests/", { query: { organization } }), toAccess);
  }
  async decideAccess(id: string, decision: "approve" | "deny" | "revoke") {
    return toAccess(obj(await planned(this.api, "POST /api/v1/support/access-requests/{id}/{decision}/", { path: { id, decision }, body: {} })));
  }
}

export class HttpSupportConsoleRepository implements SupportConsoleRepository {
  constructor(private readonly api: ApiClient) {}
  async tickets(f: TicketFilters, q: PageQuery) {
    const query = { ...list(q), search: f.search, view: f.view, status: f.status, priority: f.priority, department: f.department, scope: "console" };
    return asPage(await planned(this.api, "GET /api/v1/support/tickets/", { query }), toTicket);
  }
  async ticket(id: string) {
    return toTicket(obj(await planned(this.api, "GET /api/v1/support/tickets/{id}/", { path: { id } })));
  }
  async messages(id: string) {
    return asList(await planned(this.api, "GET /api/v1/support/tickets/{id}/messages/", { path: { id } }), toMessage);
  }
  async notes(id: string) {
    return asList(await planned(this.api, "GET /api/v1/support/tickets/{id}/notes/", { path: { id } }), toNote);
  }
  async history(id: string) {
    return asList(await planned(this.api, "GET /api/v1/support/tickets/{id}/history/", { path: { id } }), toEvent);
  }
  async customer(id: string) {
    return toCustomer(obj(await planned(this.api, "GET /api/v1/support/tickets/{id}/customer/", { path: { id } })));
  }
  async reply(id: string, body: string) {
    await planned(this.api, "POST /api/v1/support/tickets/{id}/messages/", { path: { id }, body: { body } });
  }
  async addNote(id: string, body: string) {
    await planned(this.api, "POST /api/v1/support/tickets/{id}/notes/", { path: { id }, body: { body } });
  }
  async transition(id: string, status: TicketStatus, note: string) {
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/{id}/transition/", { path: { id }, body: { status, note } })));
  }
  async setPriority(id: string, priority: Priority) {
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/{id}/priority/", { path: { id }, body: { priority } })));
  }
  async assign(id: string, agentId: string) {
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/{id}/assign/", { path: { id }, body: { agent: agentId } })));
  }
  async escalate(id: string, type: EscalationType, reason: string) {
    return toTicket(obj(await planned(this.api, "POST /api/v1/support/tickets/{id}/escalate/", { path: { id }, body: { type, reason } })));
  }
  async requestAccess(id: string, reason: string, durationMinutes: number) {
    return toAccess(obj(await planned(this.api, "POST /api/v1/support/access-requests/", { body: { ticket: id, reason, duration_minutes: durationMinutes, scope: "READ_ONLY" } })));
  }
  async conversations(q: PageQuery) {
    return asPage(await planned(this.api, "GET /api/v1/support/conversations/", { query: { ...list(q), scope: "console" } }), (r) => ({
      ...toConversation(r),
      customerName: str(r.customer_name),
      lastMessage: str(r.last_message),
    }));
  }
  async departments() {
    return asList(await planned(this.api, "GET /api/v1/support/departments/"), toDepartment);
  }
  async agents() {
    return asList(await planned(this.api, "GET /api/v1/support/agents/"), (r): SupportAgent => ({
      id: str(r.id),
      name: str(r.name),
      email: str(r.email),
      departments: strs(r.departments) as DepartmentCode[],
      groups: strs(r.groups),
      isOnline: bool(r.is_online),
      openTickets: num(r.open_tickets),
    }));
  }
  async slaPolicies() {
    return asList(await planned(this.api, "GET /api/v1/support/sla-policies/"), (r): SlaPolicy => ({
      id: str(r.id),
      name: str(r.name),
      supportTier: str(r.support_tier),
      priority: str(r.priority) as Priority,
      firstResponseMinutes: num(r.first_response_minutes),
      resolutionMinutes: numOrNull(r.resolution_minutes),
      businessHoursOnly: bool(r.business_hours_only),
    }));
  }
  async cannedResponses() {
    return asList(await planned(this.api, "GET /api/v1/support/canned-responses/"), (r): CannedResponse => ({
      id: str(r.id),
      title: str(r.title),
      language: str(r.language),
      body: str(r.body),
      department: (strOrNull(r.department) as DepartmentCode | null) ?? null,
    }));
  }
  async articles(q: PageQuery & { status?: KbStatus | "" }) {
    return asPage(await planned(this.api, "GET /api/v1/support/knowledge-base/admin/articles/", { query: { ...list(q), status: q.status } }), toKbAdmin);
  }
  async setArticleStatus(slug: string, status: KbStatus) {
    return toKbAdmin(obj(await planned(this.api, "POST /api/v1/support/knowledge-base/admin/articles/{slug}/status/", { path: { slug }, body: { status } })));
  }
  async feedback(q: PageQuery & { type?: FeedbackType | ""; status?: FeedbackStatus | "" }) {
    return asPage(await planned(this.api, "GET /api/v1/support/feedback/", { query: { ...list(q), type: q.type, status: q.status, scope: "console" } }), toFeedback);
  }
  async setFeedbackStatus(id: string, status: FeedbackStatus) {
    return toFeedback(obj(await planned(this.api, "POST /api/v1/support/feedback/{id}/status/", { path: { id }, body: { status } })));
  }
  async complaints(q: PageQuery) {
    return asPage(await planned(this.api, "GET /api/v1/support/complaints/", { query: list(q) }), (r): Complaint => ({
      id: str(r.id),
      reference: str(r.reference),
      type: str(r.type) as ComplaintType,
      subject: str(r.subject),
      status: str(r.status) as TicketStatus,
      organizationName: str(r.organization_name),
      createdAt: str(r.created_at),
    }));
  }
  async incidents() {
    return asList(await planned(this.api, "GET /api/v1/support/incidents/"), toIncident);
  }
  async saveIncident(i: { id?: string; title: string; status: IncidentStatus; components: IncidentComponent[]; message: string }) {
    const body = { title: i.title, status: i.status, components: i.components, message: i.message };
    const raw = i.id ? await planned(this.api, "PATCH /api/v1/support/incidents/{id}/", { path: { id: i.id }, body }) : await planned(this.api, "POST /api/v1/support/incidents/", { body });
    return toIncident(obj(raw));
  }
  async successAccounts(q: PageQuery) {
    return asPage(await planned(this.api, "GET /api/v1/support/customer-success/accounts/", { query: list(q) }), (r): SuccessAccount => ({
      organizationId: str(r.organization),
      organizationName: str(r.organization_name),
      planName: str(r.plan_name),
      healthStatus: (str(r.health_status) || "UNKNOWN") as SuccessAccount["healthStatus"],
      onboardingProgress: numOrNull(r.onboarding_progress),
      openTickets: num(r.open_tickets),
      lastContactAt: strOrNull(r.last_contact_at),
    }));
  }
  async metrics() {
    return asList(await planned(this.api, "GET /api/v1/support/analytics/overview/"), (r): SupportMetric => ({
      key: str(r.key),
      value: numOrNull(r.value),
      unit: (str(r.unit) || "count") as SupportMetric["unit"],
    }));
  }
}
