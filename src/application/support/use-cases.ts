import { invalid } from "@/domain/shared/errors";
import { type HelpCenterRepository, type SupportConsoleRepository, type SupportRepository } from "@/domain/support/ports";
import {
  ESCALATIONS,
  FEEDBACK_STATUSES,
  isSpam,
  PRIORITIES,
  staffTransitions,
  validateMessage,
  validatePublicRequest,
  validateSatisfaction,
  validateTicket,
} from "@/domain/support/rules";
import {
  type DepartmentCode,
  type EscalationType,
  type FeedbackStatus,
  type FeedbackType,
  type IncidentComponent,
  type IncidentStatus,
  type KbStatus,
  type NewTicket,
  type Priority,
  type PublicRequest,
  type Satisfaction,
  type Ticket,
  type TicketFilters,
  type TicketStatus,
} from "@/domain/support/types";

const PAGE = 20;
const clean = (s: string | undefined) => s?.trim() || undefined;

export function helpCenterUseCases(repo: HelpCenterRepository) {
  return {
    categories: () => repo.categories(),
    articles: (page: number, filter: { search?: string; category?: string; kind?: "ARTICLE" | "TUTORIAL" | "FAQ" } = {}) =>
      repo.articles({ page, pageSize: PAGE, search: clean(filter.search), category: clean(filter.category), kind: filter.kind }),
    article: (slug: string) => repo.article(slug),
    vote: (slug: string, helpful: boolean) => repo.vote(slug, helpful),
    incidents: () => repo.incidents(),
    /** A filled honeypot is accepted without sending anything (no signal to the bot). */
    async submit(r: PublicRequest): Promise<{ reference: string | null }> {
      const errors = validatePublicRequest(r);
      if (errors.length) invalid(errors);
      if (isSpam(r)) return { reference: null };
      return repo.submitRequest({ ...r, name: r.name.trim(), email: r.email.trim(), message: r.message.trim(), company: r.company.trim() });
    },
  };
}

export function supportUseCases(repo: SupportRepository) {
  return {
    departments: () => repo.departments(),
    categories: () => repo.categories(),
    /** The user's own requests; `organization` narrows them to one workspace (Sprint 21 workspace support page). */
    myTickets: (page: number, status = "", organization?: string) => repo.tickets({ page, pageSize: PAGE, status: status || undefined, scope: "mine", organization: organization || undefined }),
    organizationTickets: (orgId: string, page: number) => repo.tickets({ page, pageSize: PAGE, organization: orgId, scope: "organization" }),
    ticket: (id: string) => repo.ticket(id),
    messages: (id: string) => repo.messages(id),
    async create(t: NewTicket) {
      const errors = validateTicket(t);
      if (errors.length) invalid(errors);
      return repo.create({ ...t, subject: t.subject.trim(), description: t.description.trim() });
    },
    async reply(id: string, body: string) {
      const errors = validateMessage(body);
      if (errors.length) invalid(errors);
      return repo.reply(id, body.trim());
    },
    async reopen(id: string, reason: string) {
      const errors = validateMessage(reason, "reason");
      if (errors.length) invalid(errors);
      return repo.reopen(id, reason.trim());
    },
    cancel: (id: string) => repo.cancel(id),
    async rate(id: string, s: Partial<Satisfaction>) {
      const errors = validateSatisfaction(s);
      if (errors.length) invalid(errors);
      return repo.rate(id, s as Satisfaction);
    },
    sendDiagnostics: (data: Record<string, string>) => repo.sendDiagnostics(data),
    availability: (d: DepartmentCode) => repo.availability(d),
    async startChat(d: DepartmentCode, message: string) {
      const errors = validateMessage(message);
      if (errors.length) invalid(errors);
      return repo.startConversation(d, message.trim());
    },
    conversation: (id: string) => repo.conversation(id),
    chatMessages: (id: string, afterSeq: number) => repo.chatMessages(id, afterSeq),
    async sendChat(id: string, body: string) {
      const errors = validateMessage(body);
      if (errors.length) invalid(errors);
      return repo.sendChat(id, body.trim());
    },
    feedback: (page: number) => repo.feedback({ page, pageSize: PAGE }),
    async submitFeedback(f: { type: FeedbackType; title: string; description: string; module: string }) {
      const errors = [...(f.title.trim() ? [] : [{ field: "title", code: "REQUIRED", message: "required" }]), ...validateMessage(f.description, "description")];
      if (errors.length) invalid(errors);
      return repo.submitFeedback({ ...f, title: f.title.trim(), description: f.description.trim() });
    },
    accessRequests: (orgId: string) => repo.accessRequests(orgId),
    decideAccess: (id: string, decision: "approve" | "deny" | "revoke") => repo.decideAccess(id, decision),
  };
}

export function supportConsoleUseCases(repo: SupportConsoleRepository) {
  return {
    tickets: (f: TicketFilters, page: number) => repo.tickets({ ...f, search: clean(f.search) }, { page, pageSize: PAGE }),
    ticket: (id: string) => repo.ticket(id),
    messages: (id: string) => repo.messages(id),
    notes: (id: string) => repo.notes(id),
    history: (id: string) => repo.history(id),
    customer: (id: string) => repo.customer(id),
    async reply(id: string, body: string) {
      const errors = validateMessage(body);
      if (errors.length) invalid(errors);
      return repo.reply(id, body.trim());
    },
    async addNote(id: string, body: string) {
      const errors = validateMessage(body);
      if (errors.length) invalid(errors);
      return repo.addNote(id, body.trim());
    },
    async transition(t: Ticket, to: TicketStatus, note: string) {
      if (!staffTransitions(t.status).includes(to)) invalid([{ field: "status", code: "INVALID_TRANSITION", message: "invalid_transition" }]);
      if ((to === "RESOLVED" || to === "CANCELLED" || to === "DUPLICATE") && !note.trim()) invalid([{ field: "note", code: "REQUIRED", message: "required" }]);
      return repo.transition(t.id, to, note.trim());
    },
    async setPriority(id: string, p: Priority) {
      if (!PRIORITIES.includes(p)) invalid([{ field: "priority", code: "INVALID", message: "invalid_choice" }]);
      return repo.setPriority(id, p);
    },
    assign: (id: string, agentId: string) => repo.assign(id, agentId),
    async escalate(id: string, type: EscalationType, reason: string) {
      if (!ESCALATIONS.includes(type)) invalid([{ field: "type", code: "INVALID", message: "invalid_choice" }]);
      if (!reason.trim()) invalid([{ field: "reason", code: "REQUIRED", message: "required" }]);
      return repo.escalate(id, type, reason.trim());
    },
    async requestAccess(id: string, reason: string, durationMinutes: number) {
      if (!reason.trim()) invalid([{ field: "reason", code: "REQUIRED", message: "required" }]);
      if (!(durationMinutes > 0 && durationMinutes <= 240)) invalid([{ field: "duration", code: "INVALID", message: "range_1_240" }]);
      return repo.requestAccess(id, reason.trim(), durationMinutes);
    },
    conversations: (page: number) => repo.conversations({ page, pageSize: PAGE }),
    departments: () => repo.departments(),
    agents: () => repo.agents(),
    slaPolicies: () => repo.slaPolicies(),
    cannedResponses: () => repo.cannedResponses(),
    articles: (page: number, status: KbStatus | "" = "") => repo.articles({ page, pageSize: PAGE, status }),
    setArticleStatus: (slug: string, s: KbStatus) => repo.setArticleStatus(slug, s),
    feedback: (page: number, f: { type?: FeedbackType | ""; status?: FeedbackStatus | "" } = {}) => repo.feedback({ page, pageSize: PAGE, ...f }),
    async setFeedbackStatus(id: string, s: FeedbackStatus) {
      if (!FEEDBACK_STATUSES.includes(s)) invalid([{ field: "status", code: "INVALID", message: "invalid_choice" }]);
      return repo.setFeedbackStatus(id, s);
    },
    complaints: (page: number) => repo.complaints({ page, pageSize: PAGE }),
    incidents: () => repo.incidents(),
    async saveIncident(i: { id?: string; title: string; status: IncidentStatus; components: IncidentComponent[]; message: string }) {
      const errors = [
        ...(i.title.trim() ? [] : [{ field: "title", code: "REQUIRED", message: "required" }]),
        ...(i.components.length ? [] : [{ field: "components", code: "REQUIRED", message: "required" }]),
        ...(i.message.trim() ? [] : [{ field: "message", code: "REQUIRED", message: "required" }]),
      ];
      if (errors.length) invalid(errors);
      return repo.saveIncident({ ...i, title: i.title.trim(), message: i.message.trim() });
    },
    successAccounts: (page: number) => repo.successAccounts({ page, pageSize: PAGE }),
    metrics: () => repo.metrics(),
  };
}

export type HelpCenterUseCases = ReturnType<typeof helpCenterUseCases>;
export type SupportUseCases = ReturnType<typeof supportUseCases>;
export type SupportConsoleUseCases = ReturnType<typeof supportConsoleUseCases>;
