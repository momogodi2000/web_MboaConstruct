import { type Page, type PageQuery } from "../shared/page";
import {
  type AccessRequest,
  type CannedResponse,
  type ChatAvailability,
  type ChatMessage,
  type Complaint,
  type Conversation,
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
  type TicketEvent,
  type TicketFilters,
  type TicketMessage,
  type TicketStatus,
} from "./types";

/** Anonymous help center and public forms. */
export interface HelpCenterRepository {
  categories(): Promise<KbCategory[]>;
  articles(q: PageQuery & { category?: string; kind?: KbArticleSummary["kind"] }): Promise<Page<KbArticleSummary>>;
  article(slug: string): Promise<KbArticle>;
  vote(slug: string, helpful: boolean): Promise<void>;
  submitRequest(r: PublicRequest): Promise<{ reference: string }>;
  incidents(): Promise<Incident[]>;
}

/** The signed-in customer's own requests, chat, feedback and support-access decisions. */
export interface SupportRepository {
  departments(): Promise<Department[]>;
  categories(): Promise<SupportCategory[]>;
  tickets(q: PageQuery & { status?: string; organization?: string; scope?: "mine" | "organization" }): Promise<Page<Ticket>>;
  ticket(id: string): Promise<Ticket>;
  create(t: NewTicket): Promise<Ticket>;
  messages(id: string): Promise<TicketMessage[]>;
  reply(id: string, body: string): Promise<void>;
  reopen(id: string, reason: string): Promise<Ticket>;
  cancel(id: string): Promise<Ticket>;
  rate(id: string, s: Satisfaction): Promise<void>;
  sendDiagnostics(data: Record<string, string>): Promise<{ id: string }>;
  availability(department: DepartmentCode): Promise<ChatAvailability>;
  startConversation(department: DepartmentCode, message: string): Promise<Conversation>;
  conversation(id: string): Promise<Conversation>;
  chatMessages(id: string, afterSeq: number): Promise<ChatMessage[]>;
  sendChat(id: string, body: string): Promise<void>;
  feedback(q: PageQuery): Promise<Page<Feedback>>;
  submitFeedback(f: { type: FeedbackType; title: string; description: string; module: string }): Promise<Feedback>;
  accessRequests(organization: string): Promise<AccessRequest[]>;
  decideAccess(id: string, decision: "approve" | "deny" | "revoke"): Promise<AccessRequest>;
}

/** Super Admin support console (agents, supervisors, editors). */
export interface SupportConsoleRepository {
  tickets(f: TicketFilters, q: PageQuery): Promise<Page<Ticket>>;
  ticket(id: string): Promise<Ticket>;
  messages(id: string): Promise<TicketMessage[]>;
  notes(id: string): Promise<InternalNote[]>;
  history(id: string): Promise<TicketEvent[]>;
  customer(id: string): Promise<CustomerProfile>;
  reply(id: string, body: string): Promise<void>;
  addNote(id: string, body: string): Promise<void>;
  transition(id: string, status: TicketStatus, note: string): Promise<Ticket>;
  setPriority(id: string, priority: Priority): Promise<Ticket>;
  assign(id: string, agentId: string): Promise<Ticket>;
  escalate(id: string, type: EscalationType, reason: string): Promise<Ticket>;
  requestAccess(id: string, reason: string, durationMinutes: number): Promise<AccessRequest>;
  conversations(q: PageQuery): Promise<Page<Conversation & { customerName: string; lastMessage: string }>>;
  departments(): Promise<Department[]>;
  agents(): Promise<SupportAgent[]>;
  slaPolicies(): Promise<SlaPolicy[]>;
  cannedResponses(): Promise<CannedResponse[]>;
  articles(q: PageQuery & { status?: KbStatus | "" }): Promise<Page<KbAdminArticle>>;
  setArticleStatus(slug: string, status: KbStatus): Promise<KbAdminArticle>;
  feedback(q: PageQuery & { type?: FeedbackType | ""; status?: FeedbackStatus | "" }): Promise<Page<Feedback>>;
  setFeedbackStatus(id: string, status: FeedbackStatus): Promise<Feedback>;
  complaints(q: PageQuery): Promise<Page<Complaint>>;
  incidents(): Promise<Incident[]>;
  saveIncident(i: { id?: string; title: string; status: IncidentStatus; components: IncidentComponent[]; message: string }): Promise<Incident>;
  successAccounts(q: PageQuery): Promise<Page<SuccessAccount>>;
  metrics(): Promise<SupportMetric[]>;
}
